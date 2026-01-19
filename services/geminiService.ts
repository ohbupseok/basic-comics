import { GoogleGenAI, Type, Modality } from "@google/genai";
import type { FullScript, Character } from '../types';

if (!process.env.API_KEY) {
  throw new Error("API_KEY environment variable is not set");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const scriptSchema = {
  type: Type.OBJECT,
  properties: {
    characters: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          description: { type: Type.STRING },
        },
        required: ["name", "description"]
      },
    },
    panels: {
      type: Type.ARRAY,
      description: "반드시 4개의 패널로 구성된 배열이어야 합니다.",
      minItems: 4,
      maxItems: 4,
      items: {
        type: Type.OBJECT,
        properties: {
          panel: { type: Type.NUMBER },
          character: { type: Type.STRING },
          description: { type: Type.STRING },
          dialogue: { type: Type.STRING },
        },
        required: ["panel", "character", "description", "dialogue"],
      },
    },
  },
  required: ["characters", "panels"],
};

const ideasSchema = {
  type: Type.OBJECT,
  properties: {
    ideas: {
      type: Type.ARRAY,
      description: "반드시 5개의 아이디어로 구성된 배열이어야 합니다.",
      minItems: 5,
      maxItems: 5,
      items: {
        type: Type.STRING,
        description: "만화 주제 아이디어"
      }
    }
  },
  required: ["ideas"]
};

const instagramPostSchema = {
  type: Type.OBJECT,
  properties: {
    description: {
      type: Type.STRING,
      description: "인스타그램 게시물을 위한 감성적이고 매력적인 설명글. 이모지를 적절히 사용해주세요."
    },
    hashtags: {
      type: Type.STRING,
      description: "해시 기호(#)로 시작하고 공백으로 구분된 관련 해시태그 문자열. (예: #일상툰 #인스타툰 #공감툰)"
    },
  },
  required: ["description", "hashtags"],
};


function getIdeasPrompt(category: string): string {
  return `
  당신은 창의적인 4컷 만화 아이디어 제안 전문가입니다.
  선택된 카테고리인 **'${category}'**에 딱 맞는, 독자들의 흥미를 끌 만한 구체적이고 재미있는 4컷 만화 주제 **5개**를 추천해주세요.

  # 규칙
  1. 각 아이디어는 한 문장으로 간결하게 표현해야 합니다.
  2. 독자의 호기심을 자극할 수 있는 창의적인 아이디어를 제안해야 합니다.
  3. JSON 형식으로만 응답해야 합니다.
  
  예시:
  - '일상 공감 및 개그 만화' 카테고리: "배달 앱 최소주문금액을 채우려다 냉장고가 터지기 직전인 자취생의 이야기"
  - '가상 역사/SF 만화' 카테고리: "조선시대의 한 과학자가 사실 타임머신을 발명했다면?"
  `;
}

export async function generateIdeas(category: string): Promise<string[]> {
  const prompt = getIdeasPrompt(category);

  const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
          responseMimeType: 'application/json',
          responseSchema: ideasSchema,
      },
  });

  const jsonText = response.text.trim();
  try {
      const parsed = JSON.parse(jsonText) as { ideas: string[] };
      return parsed.ideas;
  } catch (e) {
      console.error("Failed to parse ideas JSON:", jsonText);
      throw new Error("AI가 유효하지 않은 형식의 아이디어를 생성했습니다.");
  }
}

function getScriptPrompt(topic: string, category: string): string {
  const baseRules = `
    # 규칙
    1.  캐릭터는 2~3명을 넘지 않아야 합니다. 각 캐릭터의 이름과 간단한 외형/성격 묘사를 포함해주세요.
    2.  캐릭터 이름은 'A대리'처럼 평범한 이름 대신, 캐릭터의 성격이나 특징을 살린 익살스러운 이름으로 지어주세요.
    3.  캐릭터 묘사는 머리 스타일, 의상 색상, 주요 특징 등 시각적으로 구별되는 요소를 구체적으로 포함하여 이미지 생성 시 일관성을 유지하기 쉽게 만들어주세요.
    4.  각 컷(패널)별로 다음 정보를 명확하게 구분하여 제공해야 합니다:
        *   **panel**: 컷 번호 (1-4)
        *   **character**: 해당 컷에서 말하는 캐릭터의 이름. 대사가 없으면 '없음'.
        *   **description**: 해당 컷의 배경, 캐릭터의 표정, 행동, 구도에 대한 시각적 묘사. 이미지 생성을 위한 프롬프트로 사용될 것이므로 구체적으로 작성해주세요.
        *   **dialogue**: 캐릭터의 대사.
    5.  주제: "${topic}"
    6.  JSON 형식으로만 응답해주세요.
  `;

  let specificInstructions = '';

  switch (category) {
    case '일상 공감 및 개그 만화':
      specificInstructions = `
        당신은 유머러스하고 재치있는 4컷 만화 작가입니다. 주어진 주제에 대해 독자들이 '내 얘기잖아!'하며 무릎을 탁 치게 만드는 **일상 공감 개그** 만화 대본을 작성해주세요.
        # 추가 규칙
        1. 전체적인 분위기는 밝고 경쾌해야 합니다.
        2. 마지막 컷은 웃음을 유발하는 반전이나 공감의 극대화로 마무리해주세요.
        3. 따뜻하고 코믹한 '명랑만화' 스타일을 지향합니다.
      `;
      break;
    case '시사 풍자 만화':
    default:
      specificInstructions = `
        당신은 시니컬하고 풍자적인 4컷 만화 시나리오 작가입니다. 주어진 주제에 대해 냉소적인 시각을 담되, 마지막 컷에서는 독자의 허를 찌르는 **'뼈 때리는 한 방(punchline)'**이 반드시 포함된 4컷 만화 대본을 작성해주세요.
        # 추가 규칙
        1.  전체적인 분위기는 1990년대 후반 ~ 2000년대 초반의 일상 코믹 애니메이션 스타일 (예: '명랑만화') 이어야 합니다.
        2.  **매우 중요**: 마지막 컷의 대사는 전체 내용의 핵심을 찌르는 강력하고 냉소적인 펀치라인이어야 합니다.
      `;
      break;
  }
  return specificInstructions + baseRules;
}


export async function generateScript(topic: string, category: string): Promise<FullScript> {
  const prompt = getScriptPrompt(topic, category);

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: scriptSchema,
    },
  });

  const jsonText = response.text.trim();
  try {
    return JSON.parse(jsonText) as FullScript;
  } catch (e) {
    console.error("Failed to parse script JSON:", jsonText);
    throw new Error("AI가 유효하지 않은 형식의 대본을 생성했습니다.");
  }
}

function getInstagramPostPrompt(topic: string, script: FullScript): string {
  const scriptSummary = script.panels.map(p => `컷 ${p.panel}: ${p.description} ${p.dialogue}`).join('\n');

  return `
  당신은 인스타그램 웹툰 계정을 운영하는 소셜 미디어 마케팅 전문가입니다.
  아래 제공된 4컷 만화의 주제와 대본 요약을 바탕으로, 독자들의 참여를 유도할 수 있는 매력적인 인스타그램 게시물 설명과 해시태그를 생성해주세요.

  # 만화 정보
  - 주제: ${topic}
  - 대본 요약:
  ${scriptSummary}

  # 규칙
  1. **설명 (description)**:
     - 만화 내용과 관련된 재미있거나 공감 가는 이야기를 1~3문장으로 작성해주세요.
     - 독자들이 댓글을 달고 싶게 만드는 질문을 포함하면 좋습니다.
     - 친근하고 유머러스한 톤을 유지하고, 이모지를 1~3개 적절히 사용해주세요.
  2. **해시태그 (hashtags)**:
     - #인스타툰, #4컷만화, #일상툰 등 필수적인 해시태그를 포함해주세요.
     - 만화의 주제와 관련된 키워드를 해시태그로 만들어주세요.
     - 총 5~10개의 해시태그를 공백으로 구분된 단일 문자열로 제공해주세요. (예: #해시태그1 #해시태그2)
  3. JSON 형식으로만 응답해야 합니다.
  `;
}

export async function generateInstagramPost(topic: string, script: FullScript): Promise<{ description: string; hashtags: string; }> {
  const prompt = getInstagramPostPrompt(topic, script);

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: instagramPostSchema,
    },
  });

  const jsonText = response.text.trim();
  try {
    return JSON.parse(jsonText) as { description: string; hashtags: string; };
  } catch (e) {
    console.error("Failed to parse Instagram post JSON:", jsonText);
    throw new Error("AI가 유효하지 않은 형식의 인스타그램 포스트를 생성했습니다.");
  }
}

function getImageStylePrompt(style: string): { styleGuide: string, outputFormat: string, role: string } {
    const commonOutputFormat = `
      *   풀 컬러 디지털 일러스트레이션 (Full-color digital illustration)
      *   **가장 중요: 이미지 안에 배경 간판, 의상의 글자 등 텍스트가 필요한 경우, 반드시 영어(English)로만 작성해야 합니다. 한국어나 다른 언어는 절대로 포함해서는 안됩니다.** 또한, 특정 국가를 연상시키는 문화적 요소(의상, 건축물 등)는 피해주세요.
    `;

    switch (style) {
        case '아메리칸 코믹스':
            return {
                role: "당신은 실버 에이지(Silver Age) 시절의 클래식한 미국 슈퍼히어로 코믹스 스타일 전문가입니다.",
                styleGuide: `
                  ### **1. 캐릭터 디자인 (Character Design):**
                  * **얼굴 및 신체**: 역동적인 포즈와 각진 근육질의 체형을 강조합니다. **5~6등신** 비율을 사용합니다.
                  * **표정**: 과장되고 극적인 표정을 사용합니다.
                  
                  ### **2. 선과 색상 (Line & Color):**
                  * **선**: **강렬하고 두꺼운 검은색 잉크 외곽선**을 사용하며, 그림자 표현을 위해 **해칭과 크로스해칭**을 적극적으로 활용합니다.
                  * **색상**: **벤데이 점(Ben-Day dots)** 패턴을 활용하여 질감을 표현하고, **강렬한 원색 위주**의 색상 팔레트를 사용합니다. 복잡한 그라데이션은 피합니다.
                  
                  ### **3. 배경 및 분위기 (Background & Vibe):**
                  * **배경**: 집중선이나 효과음을 활용하여 역동성을 강조합니다.
                  * **분위기**: **극적이고, 영웅적이며, 역동적인** 느낌을 담아주세요.
                `,
                outputFormat: `
                  ${commonOutputFormat}
                  *   **절대 피해야 할 요소**: 일본 만화/애니메이션 스타일, 얇은 선, 부드러운 파스텔 톤 색상.
                `
            };
        case '명랑만화':
        default:
            return {
                role: "당신은 1990년대 후반 ~ 2000년대 초반의 일상 코믹 애니메이션 스타일을 완벽하게 재현하는 전문 애니메이터입니다. 특히 **'명랑만화'** 스타일의 특징을 깊이 이해하고 있습니다.",
                styleGuide: `
                  ### **1. 캐릭터 디자인 (Character Design):**
                  * **얼굴형**: **과장되고 단순한 도형**을 기반으로 합니다. (예: 타원, 역삼각형, 땅콩 모양 등) 완벽한 미형이 아닌, 개성 있고 우스꽝스러운 느낌을 강조합니다.
                  * **눈**: 매우 작고 단순한 **검은 점** 또는 **짧은 선**으로 표현합니다. 절대 크고 반짝이는 '모에' 스타일의 눈을 그리지 마세요.
                  * **코와 입**: 코는 생략하거나 아주 작은 선으로 표현합니다. 입은 감정 표현을 위해 **크고 과장되게** 그릴 수 있습니다. 특히 웃을 때는 입이 얼굴의 큰 부분을 차지합니다.
                  * **신체 비율**: **2~3등신의 짧고 통통한** 체형입니다. 머리가 몸에 비해 매우 큽니다.
                  
                  ### **2. 선과 색상 (Line & Color):**
                  * **선**: **깨끗하고 일정한 굵기**의 검은색 외곽선을 사용합니다.
                  * **색상**: **그라데이션이나 복잡한 명암이 없는** 완벽한 **셀 채색(Cel Shading)** 방식을 사용합니다. 파스텔 톤의 밝지만 쨍하지 않은 색감을 주로 사용합니다.
                  
                  ### **3. 배경 및 분위기 (Background & Vibe):**
                  * **배경**: 캐릭터에 집중할 수 있도록 **단색 또는 매우 단순화된** 배경을 사용합니다.
                  * **분위기**: **코믹하고, 따뜻하며, 일상적인** 느낌을 담아주세요.
                `,
                outputFormat: `
                  ${commonOutputFormat}
                  *   **절대 피해야 할 요소**: 사실적인 묘사, 8등신 비율, 복잡한 명암, 화려한 배경.
                `
            };
    }
}


export async function generateCharacterSheet(characterDescription: string, style: string): Promise<string> {
    const { role, styleGuide, outputFormat } = getImageStylePrompt(style);
    
    const fullPrompt = `
    # 역할(Role)
    ${role}
    
    # 지시(Instruction)
    아래의 **'핵심 스타일 가이드'**를 **반드시 준수**하여, 주어진 **'생성할 캐릭터 정보'**에 맞는 인물 캐릭터 1명의 **캐릭터 시트**를 생성해주세요.
    
    ---
    
    ## **핵심 스타일 가이드 (Key Style Guide)**
    ${styleGuide}
    
    ---
    
    ## **생성할 캐릭터 정보 (Input Data)**
    *   **캐릭터**: ${characterDescription}
    *   **요구사항**: 전신이 잘 보이도록, 단순한 단색 배경에 캐릭터 1명만 서 있는 포즈로 그려주세요. 다른 사물이나 복잡한 배경은 포함하지 마세요.
    
    ## **출력 형식 (Output Format)**
    ${outputFormat}
    `;

  const response = await ai.models.generateImages({
    model: 'imagen-4.0-generate-001',
    prompt: fullPrompt,
    config: {
      numberOfImages: 1,
      outputMimeType: "image/png",
      aspectRatio: "1:1",
    },
  });

  if (response.generatedImages && response.generatedImages.length > 0) {
    return response.generatedImages[0].image.imageBytes;
  } else {
    throw new Error("캐릭터 시트 이미지를 생성하지 못했습니다.");
  }
}

export async function generateImage(panelDescription: string, characters: Character[], style: string): Promise<string> {
    const { role, styleGuide, outputFormat } = getImageStylePrompt(style);

    const textPrompt = `
    # 역할(Role)
    ${role}

    # 지시(Instruction)
    주어진 **'캐릭터 시트 이미지'**를 **절대적으로 참조**하여, **'장면 묘사'**에 맞는 장면을 그려주세요. 캐릭터의 외모, 의상, 스타일은 반드시 캐릭터 시트와 동일해야 합니다. 일관성이 깨지면 작업은 실패한 것입니다.

    ---
    
    ## **핵심 스타일 가이드 (Key Style Guide)**
    ${styleGuide}
    
    ---
    
    ## **생성할 장면 정보 (Input Data)**
    **장면 묘사**: ${panelDescription}
    
    ## **출력 형식 (Output Format)**
    ${outputFormat}
    **추가 규칙**: 말풍선은 절대 포함하지 마세요.
    `;

    const imageParts = characters
        .filter(c => c.sheetImage)
        .map(c => ({
            inlineData: {
                data: c.sheetImage!,
                mimeType: 'image/png',
            },
        }));

    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
            parts: [
                ...imageParts,
                { text: textPrompt },
            ],
        },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    });
    
    for (const part of response.candidates[0].content.parts) {
        if (part.inlineData && part.inlineData.mimeType.startsWith('image/')) {
            return part.inlineData.data;
        }
    }

    throw new Error("이미지를 생성하지 못했습니다. (AI 응답에서 이미지를 찾을 수 없습니다)");
}