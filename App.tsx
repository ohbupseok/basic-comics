import React, { useState, useCallback } from 'react';
import { generateScript, generateImage, generateCharacterSheet, generateIdeas, generateInstagramPost } from './services/geminiService';
import type { FullScript, PanelScript } from './types';
import ComicPanel from './components/ComicPanel';
import Spinner from './components/Spinner';

const artStyles = [
  '명랑만화',
  '아메리칸 코믹스',
];

const categories = [
  '일상 공감 및 개그 만화',
  '시사 풍자 만화',
];

type Step = 'STEP_1_TOPIC' | 'STEP_2_SCRIPT' | 'STEP_3_CHARACTERS' | 'STEP_4_COMIC';

const StepIndicator: React.FC<{ currentStep: Step }> = ({ currentStep }) => {
    const steps = [
        { id: 'STEP_1_TOPIC', title: '주제 선정' },
        { id: 'STEP_2_SCRIPT', title: '대본 확인' },
        { id: 'STEP_3_CHARACTERS', title: '등장인물 확인' },
        { id: 'STEP_4_COMIC', title: '만화 생성' }
    ];
    const currentStepIndex = steps.findIndex(s => s.id === currentStep);

    return (
        <div className="flex justify-center items-center my-8 w-full max-w-4xl mx-auto">
            {steps.map((step, index) => (
                <React.Fragment key={step.id}>
                    <div className="flex items-center">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg transition-colors ${index <= currentStepIndex ? 'bg-orange-500 text-white' : 'bg-gray-200 text-gray-500'}`}>
                            {index + 1}
                        </div>
                        <span className={`ml-3 font-semibold transition-colors ${index <= currentStepIndex ? 'text-orange-600' : 'text-gray-500'}`}>{step.title}</span>
                    </div>
                    {index < steps.length - 1 && (
                        <div className={`flex-1 h-1 mx-4 transition-colors ${index < currentStepIndex ? 'bg-orange-500' : 'bg-gray-200'}`}></div>
                    )}
                </React.Fragment>
            ))}
        </div>
    );
};


const App: React.FC = () => {
  const [topic, setTopic] = useState<string>('');
  const [artStyle, setArtStyle] = useState<string>(artStyles[0]);
  const [category, setCategory] = useState<string>(categories[0]);
  const [script, setScript] = useState<FullScript | null>(null);
  const [images, setImages] = useState<(string | null)[]>([null, null, null, null]);
  const [isGeneratingScript, setIsGeneratingScript] = useState<boolean>(false);
  const [isGeneratingSheets, setIsGeneratingSheets] = useState<boolean>(false);
  const [generatingImageIndex, setGeneratingImageIndex] = useState<number | null>(null);
  const [isGeneratingAllImages, setIsGeneratingAllImages] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isGeneratingIdeas, setIsGeneratingIdeas] = useState<boolean>(false);
  const [suggestedIdeas, setSuggestedIdeas] = useState<string[]>([]);
  const [currentStep, setCurrentStep] = useState<Step>('STEP_1_TOPIC');
  const [instagramPost, setInstagramPost] = useState<{description: string; hashtags: string} | null>(null);
  const [isGeneratingPost, setIsGeneratingPost] = useState<boolean>(false);

  const handleReset = () => {
    setTopic('');
    // Keep artStyle and category
    setScript(null);
    setImages([null, null, null, null]);
    setIsGeneratingScript(false);
    setIsGeneratingSheets(false);
    setGeneratingImageIndex(null);
    setIsGeneratingAllImages(false);
    setError(null);
    setSuggestedIdeas([]);
    setCurrentStep('STEP_1_TOPIC');
    setInstagramPost(null);
    setIsGeneratingPost(false);
  };

  const drawTextOnImage = useCallback((base64Image: string, panel: PanelScript): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = `data:image/png;base64,${base64Image}`;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return reject(new Error('Could not get canvas context'));
        }
  
        ctx.drawImage(img, 0, 0);
  
        if (panel.dialogue && panel.dialogue !== '없음') {
          const text = `${panel.character}: ${panel.dialogue}`;
          const fontSize = Math.max(16, canvas.width / 28);
          ctx.font = `bold ${fontSize}px 'Noto Sans KR', sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
  
          const padding = canvas.width * 0.04;
          const boxWidth = canvas.width - (padding * 2);
          
          const words = text.split(' ');
          let line = '';
          const lines = [];
          
          for(let n = 0; n < words.length; n++) {
            const testLine = line + words[n] + ' ';
            const metrics = ctx.measureText(testLine);
            const testWidth = metrics.width;
            if (testWidth > boxWidth && n > 0) {
              lines.push(line);
              line = words[n] + ' ';
            } else {
              line = testLine;
            }
          }
          lines.push(line);
          
          const lineHeight = fontSize * 1.3;
          const boxHeight = (lines.length * lineHeight) + padding;
          const boxY = canvas.height - boxHeight - padding;
  
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.fillRect(padding, boxY, boxWidth, boxHeight);
  
          for(let i = 0; i < lines.length; i++) {
            const currentLine = lines[i].trim();
            const yPos = boxY + (padding / 2) + (i * lineHeight);
            let xPos = padding + (padding / 2);
      
            if (i === 0 && currentLine.startsWith(panel.character + ':')) {
              const characterPart = `${panel.character}: `;
              const dialoguePart = currentLine.substring(characterPart.length);
      
              ctx.fillStyle = '#F97316';
              ctx.fillText(characterPart, xPos, yPos);
      
              const characterMetrics = ctx.measureText(characterPart);
              xPos += characterMetrics.width;
      
              ctx.fillStyle = '#000000';
              ctx.fillText(dialoguePart, xPos, yPos);
            } else {
              ctx.fillStyle = '#000000';
              ctx.fillText(currentLine, xPos, yPos);
            }
          }
        }
        resolve(canvas.toDataURL('image/png').split(',')[1]);
      };
      img.onerror = (err) => reject(err);
    });
  }, []);

  const handleGenerateIdeas = useCallback(async () => {
    setIsGeneratingIdeas(true);
    setError(null);
    setSuggestedIdeas([]);
    try {
      const ideas = await generateIdeas(category);
      setSuggestedIdeas(ideas);
    } catch (err) {
      setError(err instanceof Error ? err.message : '아이디어 추천 중 오류가 발생했습니다.');
      console.error(err);
    } finally {
      setIsGeneratingIdeas(false);
    }
  }, [category]);

  const handleGenerateScript = useCallback(async () => {
    if (!topic.trim()) {
      setError('주제를 입력해주세요.');
      return;
    }
    setIsGeneratingScript(true);
    setError(null);
    setScript(null);
    setImages([null, null, null, null]);
    try {
      const generatedScript = await generateScript(topic, category);
      if(generatedScript.panels.length !== 4){
        throw new Error("AI가 4컷 만화 대본을 생성하지 못했습니다. 다시 시도해주세요.");
      }
      setScript(generatedScript);
      setCurrentStep('STEP_2_SCRIPT');
    } catch (err) {
      setError(err instanceof Error ? err.message : '대본 생성 중 오류가 발생했습니다.');
      console.error(err);
    } finally {
      setIsGeneratingScript(false);
    }
  }, [topic, category]);
  
  const handleGenerateCharacterSheets = useCallback(async () => {
    if (!script) return;
    setIsGeneratingSheets(true);
    setError(null);
    try {
        const sheetPromises = script.characters.map(char => 
            generateCharacterSheet(char.description, artStyle)
        );
        const sheetImages = await Promise.all(sheetPromises);
        
        const updatedCharacters = script.characters.map((char, index) => ({
            ...char,
            sheetImage: sheetImages[index],
        }));
        const finalScript = { ...script, characters: updatedCharacters };
        setScript(finalScript);
        setCurrentStep('STEP_3_CHARACTERS');
    } catch (err) {
      setError(err instanceof Error ? err.message : '캐릭터 생성 중 오류가 발생했습니다.');
      console.error(err);
    } finally {
        setIsGeneratingSheets(false);
    }
  }, [script, artStyle]);


  const handleGenerateImage = useCallback(async (panelIndex: number) => {
    if (!script) return;
    setGeneratingImageIndex(panelIndex);
    setError(null);
    try {
      const panel = script.panels[panelIndex];
      const rawImageBytes = await generateImage(panel.description, script.characters, artStyle);
      const imageWithText = await drawTextOnImage(rawImageBytes, panel);

      setImages(prevImages => {
        const newImages = [...prevImages];
        newImages[panelIndex] = imageWithText;
        return newImages;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '이미지 생성 중 오류가 발생했습니다.');
      console.error(err);
    } finally {
      setGeneratingImageIndex(null);
    }
  }, [script, drawTextOnImage, artStyle]);

  const handleGenerateInstagramPost = useCallback(async (currentTopic: string, currentScript: FullScript) => {
    setIsGeneratingPost(true);
    try {
        const post = await generateInstagramPost(currentTopic, currentScript);
        setInstagramPost(post);
    } catch (err) {
        console.error("Failed to generate Instagram post:", err);
    } finally {
        setIsGeneratingPost(false);
    }
  }, []);

  const handleGenerateAllImages = useCallback(async () => {
    if (!script) return;
    setIsGeneratingAllImages(true);
    setError(null);
    setGeneratingImageIndex(null);
    setInstagramPost(null);
    try {
        const generatedImages = await Promise.all(
            script.panels.map(async (panel) => {
                const rawImageBytes = await generateImage(panel.description, script.characters, artStyle);
                return await drawTextOnImage(rawImageBytes, panel);
            })
        );
        setImages(generatedImages);
        handleGenerateInstagramPost(topic, script);
    } catch (err) {
        setError(err instanceof Error ? err.message : '전체 이미지 생성 중 오류가 발생했습니다.');
        console.error(err);
    } finally {
        setIsGeneratingAllImages(false);
    }
  }, [script, drawTextOnImage, artStyle, topic, handleGenerateInstagramPost]);

  const handleDownload = useCallback(async (layout: 'grid' | 'horizontal' | 'vertical') => {
    if (!images.every(img => img)) {
      setError("모든 이미지가 생성되어야 저장할 수 있습니다.");
      return;
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError("캔버스를 생성할 수 없습니다.");
      return;
    }

    const imageElements = await Promise.all(images.map(imgData => {
      return new Promise<HTMLImageElement>((resolve) => {
        const img = new Image();
        img.src = `data:image/png;base64,${imgData}`;
        img.onload = () => resolve(img);
      });
    }));

    const panelWidth = imageElements[0].width;
    const panelHeight = imageElements[0].height;
    const gap = 20;

    if (layout === 'grid') {
      canvas.width = panelWidth * 2 + gap;
      canvas.height = panelHeight * 2 + gap;
    } else if (layout === 'horizontal') {
      canvas.width = panelWidth * 4 + gap * 3;
      canvas.height = panelHeight;
    } else {
      canvas.width = panelWidth;
      canvas.height = panelHeight * 4 + gap * 3;
    }
    
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (layout === 'grid') {
      ctx.drawImage(imageElements[0], 0, 0);
      ctx.drawImage(imageElements[1], panelWidth + gap, 0);
      ctx.drawImage(imageElements[2], 0, panelHeight + gap);
      ctx.drawImage(imageElements[3], panelWidth + gap, panelHeight + gap);
    } else if (layout === 'horizontal') {
      imageElements.forEach((img, i) => ctx.drawImage(img, i * (panelWidth + gap), 0));
    } else {
      imageElements.forEach((img, i) => ctx.drawImage(img, 0, i * (panelHeight + gap)));
    }

    const link = document.createElement('a');
    link.download = `4-cut-comic-${layout}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();

  }, [images]);

  const handleDownloadIndividual = useCallback(() => {
    if (!images.every(img => img)) {
      setError("모든 이미지가 생성되어야 저장할 수 있습니다.");
      return;
    }

    images.forEach((imgData, index) => {
      if (imgData) {
        const link = document.createElement('a');
        link.download = `4-cut-comic-panel-${index + 1}.png`;
        link.href = `data:image/png;base64,${imgData}`;
        link.click();
      }
    });
  }, [images]);
  
  const handleCopyToClipboard = useCallback((text: string, type: '설명' | '해시태그') => {
    navigator.clipboard.writeText(text).then(() => {
        alert(`${type}이(가) 클립보드에 복사되었습니다!`);
    }).catch(err => {
        setError('클립보드 복사에 실패했습니다. 브라우저 설정을 확인해주세요.');
        console.error('Copy to clipboard failed:', err);
    });
  }, []);

  const placeholderPanels: PanelScript[] = [
    { panel: 1, character: '', description: '대본을 먼저 생성해주세요.', dialogue: '' },
    { panel: 2, character: '', description: '만화로 만들고 싶은', dialogue: '' },
    { panel: 3, character: '', description: '주제를 입력하고', dialogue: '' },
    { panel: 4, character: '', description: "'대본 생성' 버튼을 누르세요.", dialogue: '' },
  ];
  
  const panelsToRender = script ? script.panels : placeholderPanels;
  const isBusy = isGeneratingScript || isGeneratingSheets || generatingImageIndex !== null || isGeneratingAllImages || isGeneratingIdeas;
  const allImagesGenerated = images.every(img => img !== null);

  return (
    <div className="container mx-auto p-4 md:p-8 font-sans bg-amber-50 min-h-screen">
       <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Gugi&family=Noto+Sans+KR:wght@400;700&display=swap');
        body { font-family: 'Noto Sans KR', sans-serif; }
      `}</style>
      <header className="text-center mb-8">
        <h1 className="text-4xl md:text-5xl font-bold text-orange-600" style={{ fontFamily: "'Gugi', cursive" }}>
          4컷 만능 만화 생성기
          <sup className="text-xl md:text-2xl font-bold text-green-600 ml-2">BASIC</sup>
        </h1>
        <p className="text-slate-600 mt-2">
          카테고리와 주제를 선택하고 나만의 만화를 만들어보세요.<br/>
          원본 소스와 좀 더 다양한 그림 스타일과 장르를 원하시면 채널 멤버십에 가입하세요.
        </p>
      </header>
      
      <StepIndicator currentStep={currentStep} />

      <main>
        {error && (
          <div className="max-w-2xl mx-auto my-4 p-4 bg-red-100 border border-red-400 text-red-700 rounded-lg text-center">
            <strong>오류:</strong> {error}
          </div>
        )}

        {currentStep === 'STEP_1_TOPIC' && (
            <div className="max-w-2xl mx-auto p-6 bg-white rounded-xl shadow-lg border-2 border-orange-100">
                <div className="mb-4">
                  <label htmlFor="style-select" className="block text-sm font-medium text-gray-700 mb-1">
                    그림 스타일 선택
                  </label>
                  <select
                    id="style-select"
                    value={artStyle}
                    onChange={(e) => setArtStyle(e.target.value)}
                    className="w-full p-3 border-2 border-orange-200 rounded-lg focus:ring-2 focus:ring-orange-400 focus:border-orange-400 transition bg-white text-black"
                    disabled={isBusy}
                  >
                    {artStyles.map(style => <option key={style} value={style}>{style}</option>)}
                  </select>
                </div>
                <div className="mb-4">
                <label htmlFor="category-select" className="block text-sm font-medium text-gray-700 mb-1">
                    만화 장르(내용) 선택
                </label>
                <div className="flex items-center gap-2">
                    <select
                    id="category-select"
                    value={category}
                    onChange={(e) => {
                        setCategory(e.target.value);
                        setSuggestedIdeas([]);
                    }}
                    className="w-full p-3 border-2 border-orange-200 rounded-lg focus:ring-2 focus:ring-orange-400 focus:border-orange-400 transition bg-white text-black"
                    disabled={isBusy}
                    >
                    {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                    </select>
                    <button
                        onClick={handleGenerateIdeas}
                        disabled={isBusy}
                        className="flex-shrink-0 px-4 py-3 bg-teal-500 text-white font-bold rounded-lg hover:bg-teal-600 transition-colors disabled:bg-gray-400 w-14 h-14 flex items-center justify-center"
                        title="선택한 장르에 맞는 아이디어를 추천받습니다."
                    >
                        {isGeneratingIdeas ? <Spinner /> : <span className="text-2xl">💡</span>}
                    </button>
                </div>
                </div>

                {suggestedIdeas.length > 0 && (
                <div className="mb-4 p-4 bg-amber-100 rounded-lg border border-amber-200">
                    <h4 className="font-bold text-orange-800 mb-2">이런 주제는 어때요? (클릭하여 선택)</h4>
                    <div className="flex flex-wrap gap-2">
                        {suggestedIdeas.map((idea, index) => (
                            <button 
                                key={index}
                                onClick={() => setTopic(idea)} 
                                className="text-sm text-left px-3 py-1 bg-white rounded-full hover:bg-orange-100 border border-orange-200 transition-colors shadow-sm text-orange-800"
                            >
                            {idea}
                            </button>
                        ))}
                    </div>
                </div>
                )}

                <textarea
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="예: 요즘 물가 상승에 대한 나의 생각... 또는 아이디어를 추천받으세요!"
                className="w-full p-3 border-2 border-orange-200 rounded-lg focus:ring-2 focus:ring-orange-400 focus:border-orange-400 transition resize-none"
                rows={3}
                disabled={isBusy}
                />
                <button
                onClick={handleGenerateScript}
                disabled={isBusy}
                className="w-full mt-4 px-6 py-3 bg-orange-500 text-white font-bold text-lg rounded-lg hover:bg-orange-600 transition-transform transform hover:scale-105 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center"
                >
                {isGeneratingScript ? <><Spinner /><span className="ml-2">대본 생성중...</span></> : '대본 생성하기'}
                </button>
            </div>
        )}
        
        {currentStep === 'STEP_2_SCRIPT' && script && (
          <div className="max-w-4xl mx-auto mt-8 p-6 bg-white rounded-xl shadow-lg border-2 border-orange-100">
              <h3 className="text-2xl font-bold text-center text-orange-800 mb-6">생성된 대본 확인</h3>
              
              <div className="mb-8">
                  <h4 className="font-bold text-lg text-orange-700 mb-3 border-b-2 border-orange-200 pb-2">등장인물</h4>
                  <div className="space-y-3">
                      {script.characters.map(char => (
                          <div key={char.name} className="p-4 bg-amber-50 rounded-lg shadow-sm">
                              <p className="font-bold text-slate-800">{char.name}</p>
                              <p className="text-sm text-slate-600 mt-1">{char.description}</p>
                          </div>
                      ))}
                  </div>
              </div>

              <div>
                  <h4 className="font-bold text-lg text-orange-700 mb-3 border-b-2 border-orange-200 pb-2">4컷 대본</h4>
                  <div className="space-y-4">
                      {script.panels.map(panel => (
                          <div key={panel.panel} className="p-4 bg-amber-50 rounded-lg shadow-sm">
                              <p className="font-bold text-slate-800">패널 #{panel.panel}</p>
                              <p className="text-sm text-slate-600 mt-2"><span className="font-semibold">장면 묘사:</span> {panel.description}</p>
                              {panel.dialogue && panel.dialogue !== '없음' && (
                                  <p className="text-sm text-slate-800 mt-2 bg-white p-2 rounded-md border border-orange-100"><span className="font-bold text-orange-700">{panel.character}:</span> {panel.dialogue}</p>
                              )}
                          </div>
                      ))}
                  </div>
              </div>
              
              <div className="mt-8 flex justify-center gap-4">
                  <button onClick={() => setCurrentStep('STEP_1_TOPIC')} className="px-6 py-3 bg-gray-400 text-white font-bold rounded-lg hover:bg-gray-500 transition">
                      주제 수정
                  </button>
                  <button onClick={handleGenerateCharacterSheets} disabled={isBusy} className="px-6 py-3 bg-green-500 text-white font-bold rounded-lg hover:bg-green-600 transition disabled:bg-gray-400 flex items-center justify-center">
                      {isGeneratingSheets ? <><Spinner /><span className="ml-2">캐릭터 생성중...</span></> : '캐릭터 생성하고 계속하기'}
                  </button>
              </div>
          </div>
        )}

        {currentStep === 'STEP_3_CHARACTERS' && script?.characters && (
          <div className="max-w-4xl mx-auto mt-8 p-6 bg-white rounded-xl shadow-lg border-2 border-orange-100">
            <h3 className="text-2xl font-bold text-center text-orange-800 mb-6">등장인물 확인</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {script.characters.map(char => (
                <div key={char.name} className="flex flex-col items-center text-center p-4 bg-amber-50 rounded-lg shadow-sm border border-orange-100">
                  {char.sheetImage ? (
                    <img src={`data:image/png;base64,${char.sheetImage}`} alt={`${char.name} 시트`} className="w-32 h-32 object-cover rounded-full border-4 border-orange-200 mb-3" />
                  ) : (
                    <div className="w-32 h-32 bg-gray-200 rounded-full flex items-center justify-center border-4 border-orange-200 mb-3">
                      <Spinner />
                    </div>
                  )}
                  <div>
                    <p className="font-bold text-lg text-orange-700">{char.name}</p>
                    <p className="text-sm text-slate-600 mt-1">{char.description}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-8 flex justify-center gap-4">
                <button onClick={handleReset} className="px-6 py-3 bg-gray-400 text-white font-bold rounded-lg hover:bg-gray-500 transition">
                    처음부터 다시하기
                </button>
                <button onClick={() => setCurrentStep('STEP_4_COMIC')} className="px-6 py-3 bg-green-500 text-white font-bold rounded-lg hover:bg-green-600 transition">
                    만화 생성하러 가기
                </button>
            </div>
          </div>
        )}

        {currentStep === 'STEP_4_COMIC' && (
            <>
                <div className="max-w-4xl mx-auto mt-6 text-center">
                    <button
                        onClick={handleGenerateAllImages}
                        disabled={isBusy || allImagesGenerated}
                        className="px-8 py-3 bg-green-500 text-white font-bold text-lg rounded-lg hover:bg-green-600 transition-transform transform hover:scale-105 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center mx-auto"
                    >
                        {isGeneratingAllImages ? <><Spinner /><span className="ml-2">생성중...</span></> : '모든 이미지 한번에 생성'}
                    </button>
                </div>

                <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl mx-auto">
                    {panelsToRender.map((panel, index) => (
                        <ComicPanel
                        key={panel.panel}
                        panel={panel}
                        imageData={images[index]}
                        isLoading={generatingImageIndex === index || (isGeneratingAllImages && !images[index])}
                        onGenerateImage={() => handleGenerateImage(index)}
                        isScriptGenerated={!!script}
                        />
                    ))}
                </div>

                {allImagesGenerated && (
                    <>
                    <div className="max-w-4xl mx-auto mt-10 p-6 bg-white rounded-xl shadow-lg border-2 border-orange-100">
                        <h3 className="text-xl font-bold text-center text-orange-800 mb-4">만화 저장하기</h3>
                        <div className="flex justify-center items-center gap-4 flex-wrap">
                        <button onClick={() => handleDownload('grid')} className="px-5 py-2 bg-blue-500 text-white font-semibold rounded-lg hover:bg-blue-600 transition">
                            바둑판 (2x2) 저장
                        </button>
                        <button onClick={() => handleDownload('horizontal')} className="px-5 py-2 bg-blue-500 text-white font-semibold rounded-lg hover:bg-blue-600 transition">
                            가로 연속 저장
                        </button>
                        <button onClick={() => handleDownload('vertical')} className="px-5 py-2 bg-blue-500 text-white font-semibold rounded-lg hover:bg-blue-600 transition">
                            세로 연속 저장
                        </button>
                        <button onClick={handleDownloadIndividual} className="px-5 py-2 bg-blue-500 text-white font-semibold rounded-lg hover:bg-blue-600 transition">
                            개별 파일로 저장
                        </button>
                        </div>
                    </div>
                    
                    <div className="max-w-4xl mx-auto mt-10 p-6 bg-white rounded-xl shadow-lg border-2 border-teal-100">
                        <h3 className="text-xl font-bold text-center text-teal-800 mb-4">인스타그램 포스트 추천</h3>
                        {isGeneratingPost && (
                            <div className="flex flex-col items-center justify-center text-teal-600">
                            <Spinner />
                            <p className="mt-2">게시물 내용과 해시태그를 생성하고 있어요...</p>
                            </div>
                        )}
                        {instagramPost && !isGeneratingPost && (
                            <div className="space-y-6">
                            <div>
                                <div className="flex justify-between items-center mb-2">
                                <h4 className="font-bold text-teal-700">추천 설명</h4>
                                <button onClick={() => handleCopyToClipboard(instagramPost.description, '설명')} className="px-4 py-1.5 bg-teal-500 text-white text-sm font-semibold rounded-lg hover:bg-teal-600 transition">
                                    설명 복사
                                </button>
                                </div>
                                <p className="p-4 bg-teal-50 rounded-lg text-gray-800 whitespace-pre-wrap">{instagramPost.description}</p>
                            </div>
                            <div>
                                <div className="flex justify-between items-center mb-2">
                                <h4 className="font-bold text-teal-700">추천 해시태그</h4>
                                <button onClick={() => handleCopyToClipboard(instagramPost.hashtags, '해시태그')} className="px-4 py-1.5 bg-teal-500 text-white text-sm font-semibold rounded-lg hover:bg-teal-600 transition">
                                    해시태그 복사
                                </button>
                                </div>
                                <p className="p-4 bg-teal-50 rounded-lg text-teal-800 font-mono text-sm break-words">{instagramPost.hashtags}</p>
                            </div>
                            </div>
                        )}
                    </div>
                    </>
                )}
                 <div className="mt-8 text-center">
                    <button onClick={handleReset} className="px-6 py-3 bg-gray-400 text-white font-bold rounded-lg hover:bg-gray-500 transition">
                        처음부터 다시하기
                    </button>
                </div>
            </>
        )}
      </main>

      <footer className="text-center mt-12 text-slate-500 text-sm space-y-3">
        <p>개발자 : GPT PARK</p>
        <a
          href="https://www.youtube.com/@AIFACT-GPTPARK"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center px-4 py-2 bg-red-600 text-white font-bold rounded-lg hover:bg-red-700 transition-colors shadow"
        >
          <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"></path>
          </svg>
          개발자 유튜브 바로가기
        </a>
        <p className="pt-2">Powered by Google Gemini</p>
      </footer>
    </div>
  );
};

export default App;