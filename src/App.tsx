import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User, Home, ShieldAlert, Trophy, Play, RotateCcw, Volume2, Music, VolumeX, Info, ChevronRight } from 'lucide-react';
import confetti from 'canvas-confetti';

// --- Types & Constants ---
type Point = { x: number; y: number };
type Entity = Point & { id: number; type: 'sheep' | 'wolf'; velocity: Point; status: 'active' | 'saved' | 'caught' };

const CANVAS_SIZE = 600;
const DOG_RADIUS = 30;
const SHEEP_RADIUS = 15;
const WOLF_RADIUS = 18;
const GOM_SIZE = 120;
const GOM_POS = { x: CANVAS_SIZE - GOM_SIZE - 20, y: 20 }; // Top Right

const INITIAL_SHEEP_COUNT = 5;
const LOGO_URL = "https://static.wixstatic.com/media/7e2174_63be697a3dd64d06b050165599965a9a~mv2.png";

// --- Helper Functions ---
const dist = (p1: Point, p2: Point) => Math.sqrt((p1.x - p2.x) ** 2 + (p1.y - p2.y) ** 2);
const normalize = (p: Point) => {
  const d = Math.sqrt(p.x * p.x + p.y * p.y);
  return d === 0 ? { x: 0, y: 0 } : { x: p.x / d, y: p.y / d };
};

export default function App() {
  const [gameState, setGameState] = useState<'START' | 'PLAYING' | 'GAMEOVER' | 'VICTORY' | 'LEVEL_UP'>('START');
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [dogPos, setDogPos] = useState<Point>({ x: 100, y: 500 });
  const [entities, setEntities] = useState<Entity[]>([]);
  const [isBarking, setIsBarking] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [lostCount, setLostCount] = useState(0);
  const [totalLostInGame, setTotalLostInGame] = useState(0);
  const [evaluation, setEvaluation] = useState('');
  const [isMuted, setIsMuted] = useState(false);
  const [gameScale, setGameScale] = useState(1);

  const requestRef = useRef<number>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastBarkTime = useRef(0);
  const bgMusicRef = useRef<HTMLAudioElement | null>(null);

  // Handle scaling for responsiveness
  useEffect(() => {
    const updateScale = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setGameScale(rect.width / CANVAS_SIZE);
      }
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  // --- Audio ---
  const playSound = (type: 'whistle' | 'bleat' | 'growl' | 'win' | 'lose') => {
    const sounds = {
      whistle: 'https://www.soundjay.com/human/sounds/human-whistle-01.mp3',
      bleat: 'https://www.soundjay.com/nature/sheep-bleat-01.mp3',
      growl: 'https://www.soundjay.com/nature/sheep-bleat-02.mp3', // Intense sheep sound for "caught"
      win: 'https://www.soundjay.com/misc/sounds/bell-ring-01.mp3',
      lose: 'https://www.soundjay.com/misc/sounds/fail-trombone-01.mp3'
    };
    const audio = new Audio(sounds[type]);
    
    if (type === 'growl') {
      audio.volume = 0.9; // Very loud for the "painful" effect
      // Duck background music if playing
      if (bgMusicRef.current && !isMuted && gameState === 'PLAYING') {
        bgMusicRef.current.volume = 0.02;
        setTimeout(() => {
          if (bgMusicRef.current) bgMusicRef.current.volume = 0.15;
        }, 1200);
      }
    } else {
      audio.volume = 0.3;
    }
    
    audio.play().catch(() => {});
  };

  // Background Music Logic
  useEffect(() => {
    if (!bgMusicRef.current) {
      bgMusicRef.current = new Audio('https://static.wixstatic.com/mp3/7e2174_78fa8aea03ff45c4a8b6a70a2d548093.mp3');
      bgMusicRef.current.loop = true;
      bgMusicRef.current.volume = 0.15;
    }

    if (gameState === 'PLAYING' && !isMuted) {
      if (bgMusicRef.current.paused) {
        bgMusicRef.current.play().catch(() => {});
      }
    } else {
      bgMusicRef.current.pause();
    }

    return () => {
      if (bgMusicRef.current) {
        bgMusicRef.current.pause();
      }
    };
  }, [gameState, level, isMuted]);

  // --- Game Logic ---
  const initLevel = useCallback((lvl: number) => {
    const newEntities: Entity[] = [];
    // Spawn Sheep
    for (let i = 0; i < INITIAL_SHEEP_COUNT + lvl * 2; i++) {
      newEntities.push({
        id: Math.random(),
        type: 'sheep',
        x: 50 + Math.random() * 200,
        y: 350 + Math.random() * 200,
        velocity: { x: 0, y: 0 },
        status: 'active'
      });
    }
    // Spawn Stationary Wolves (Traps)
    // Level 1: 1 wolf in center
    // Higher levels: More wolves in strategic spots
    const wolfCount = Math.min(lvl, 4);
    const wolfSpots = [
      { x: CANVAS_SIZE / 2, y: CANVAS_SIZE / 2 },
      { x: CANVAS_SIZE / 3, y: CANVAS_SIZE / 2.5 },
      { x: CANVAS_SIZE / 1.5, y: CANVAS_SIZE / 1.8 },
      { x: CANVAS_SIZE / 2, y: CANVAS_SIZE / 4 },
    ];

    for (let i = 0; i < wolfCount; i++) {
      newEntities.push({
        id: Math.random() + 1000,
        type: 'wolf',
        x: wolfSpots[i].x,
        y: wolfSpots[i].y,
        velocity: { x: 0, y: 0 },
        status: 'active'
      });
    }

    setEntities(newEntities);
    setSavedCount(0);
    setLostCount(0);
    if (lvl === 1) setTotalLostInGame(0);
    setGameState('PLAYING');
  }, []);

  const handleWhistle = useCallback(() => {
    const now = Date.now();
    if (now - lastBarkTime.current < 500) return;
    lastBarkTime.current = now;
    setIsBarking(true);
    playSound('whistle');
    setTimeout(() => setIsBarking(false), 300);
  }, []);

  const update = useCallback(() => {
    if (gameState !== 'PLAYING') return;

    setEntities(prev => {
      const next = prev.map(e => {
        if (e.status !== 'active') return e;

        // Difficulty scaling: friction gets closer to 1.0, making sheep "slippery"
        const friction = 0.95 + (level * 0.003); 
        let vx = e.velocity.x * friction;
        let vy = e.velocity.y * friction;

        if (e.type === 'sheep') {
          // 1. Flee from Dog
          const dToDog = dist(e, dogPos);
          if (dToDog < 120) {
            const dir = normalize({ x: e.x - dogPos.x, y: e.y - dogPos.y });
            const force = isBarking ? 5 : 1.5;
            vx += dir.x * force;
            vy += dir.y * force;
          }

          // 2. Saved Check (GOM)
          if (e.x > GOM_POS.x && e.x < GOM_POS.x + GOM_SIZE && e.y > GOM_POS.y && e.y < GOM_POS.y + GOM_SIZE) {
            setSavedCount(s => s + 1);
            setScore(sc => sc + 100);
            return { ...e, status: 'saved' as const };
          }
        }

        if (e.type === 'wolf') {
          // Wolves are now stationary traps. 
          // They don't move, but they still scare sheep (flee logic above).
          vx = 0;
          vy = 0;
        }

        // Boundary check
        let nx = e.x + vx;
        let ny = e.y + vy;
        if (nx < 0 || nx > CANVAS_SIZE) vx *= -1;
        if (ny < 0 || ny > CANVAS_SIZE) vy *= -1;

        return { ...e, x: e.x + vx, y: e.y + vy, velocity: { x: vx, y: vy } };
      });

      // Handle "Caught" sheep and update lost count
      const wolfPositions = next.filter(w => w.type === 'wolf' && w.status === 'active');
      let newlyCaught = 0;
      const updatedEntities = next.map(e => {
        if (e.type === 'sheep' && e.status === 'active') {
          const isCaught = wolfPositions.some(w => dist(e, w) < 25); // Slightly larger catch radius for traps
          if (isCaught) {
            newlyCaught++;
            playSound('growl');
            return { ...e, status: 'caught' as const };
          }
        }
        return e;
      });
      if (newlyCaught > 0) {
        setLostCount(l => l + newlyCaught);
        setTotalLostInGame(t => t + newlyCaught);
      }
      return updatedEntities;
    });

    // No more random wolf spawning - they are pre-placed traps
    
    requestRef.current = requestAnimationFrame(update);
  }, [gameState, dogPos, isBarking, level]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(update);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [update]);

  // --- Input Handling ---
  const handleMouseMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (!containerRef.current || gameState !== 'PLAYING') return;
    const rect = containerRef.current.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    
    // Scale coordinates from actual screen size to 600x600 game logic size
    const scaleX = CANVAS_SIZE / rect.width;
    const scaleY = CANVAS_SIZE / rect.height;

    setDogPos({
      x: Math.max(0, Math.min(CANVAS_SIZE, (clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(CANVAS_SIZE, (clientY - rect.top) * scaleY))
    });
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleWhistle();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleWhistle]);

  // --- Win/Loss Conditions ---
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const activeSheep = entities.filter(e => e.type === 'sheep' && e.status === 'active');
    const totalSheep = entities.filter(e => e.type === 'sheep').length;
    
    if (activeSheep.length === 0 && totalSheep > 0) {
      if (savedCount > totalSheep / 2) {
        if (level >= 10) {
          // Final Evaluation
          if (totalLostInGame === 0) {
            setEvaluation('SÜPER ÇOBAN');
            confetti();
          } else if (totalLostInGame < 5) {
            setEvaluation('İYİ ÇOBANSIN');
          } else if (totalLostInGame < 15) {
            setEvaluation('İDARE EDER');
          } else {
            setEvaluation('İYİ ÇOBAN DEĞİLSİN');
          }
          setGameState('VICTORY');
          playSound('win');
        } else {
          setGameState('LEVEL_UP');
          playSound('win');
        }
      } else {
        setGameState('GAMEOVER');
        playSound('lose');
      }
    }
  }, [entities, gameState, savedCount, level, initLevel, totalLostInGame]);

  return (
    <div className="min-h-screen bg-stone-900 flex flex-col items-center justify-center p-4 font-sans text-stone-100">
      {/* Header Branding */}
      <div className="flex flex-col items-center mb-3 md:mb-6 text-center w-full max-w-[600px] px-4">
        <img 
          src={LOGO_URL} 
          alt="İzmir Patnoslular Derneği Logo" 
          className="w-10 md:w-16 h-auto mb-2 md:mb-4"
          referrerPolicy="no-referrer"
        />
        <h1 className="text-sm md:text-xl font-black tracking-tighter text-white uppercase drop-shadow-lg">
          İzmir Patnoslular Derneği
        </h1>
        
        <div className="flex items-center w-full gap-2 mt-1 md:mt-2">
          <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-emerald-500/50"></div>
          <h2 className="text-[10px] md:text-base font-black text-emerald-400 tracking-[0.1em] md:tracking-[0.15em] uppercase whitespace-nowrap drop-shadow-md">
            Şıvan Oyunu
          </h2>
          <div className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-emerald-500/50"></div>
        </div>
      </div>

      {/* Stats Bar */}
      <div className="w-full max-w-[600px] flex justify-between items-center mb-3 bg-stone-800/50 p-3 md:p-4 rounded-2xl border border-stone-700/50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-500 rounded-lg flex items-center justify-center shadow-lg">
            <Home className="text-white w-6 h-6" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-stone-500 uppercase tracking-widest">Güvenli Bölge</p>
            <p className="text-sm font-black text-emerald-400">GOM</p>
          </div>
        </div>
        
        <div className="flex items-center gap-6">
          <button 
            onClick={() => setIsMuted(!isMuted)}
            className={`w-10 h-10 rounded-lg flex items-center justify-center transition-all ${isMuted ? 'bg-red-500/20 text-red-400 border border-red-500/50' : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/50'}`}
            title={isMuted ? "Müziği Başlat" : "Müziği Durdur"}
          >
            {isMuted ? <VolumeX className="w-5 h-5" /> : <Music className="w-5 h-5" />}
          </button>

          <div className="text-right">
            <p className="text-[10px] font-bold text-stone-500 uppercase">Skor</p>
            <p className="text-xl font-mono font-bold">{score.toString().padStart(6, '0')}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-bold text-stone-500 uppercase">Seviye</p>
            <p className="text-xl font-mono font-bold text-emerald-400">{level}/10</p>
          </div>
        </div>
      </div>

      {/* Game Area */}
      <div 
        ref={containerRef}
        className="relative w-full max-w-[600px] aspect-square bg-stone-800 rounded-3xl border-4 border-stone-700 shadow-2xl overflow-hidden cursor-none touch-none"
        onMouseMove={handleMouseMove}
        onTouchMove={handleMouseMove}
        onClick={handleWhistle}
      >
        <div 
          className="absolute inset-0 origin-top-left"
          style={{ 
            width: CANVAS_SIZE, 
            height: CANVAS_SIZE, 
            transform: `scale(${gameScale})` 
          }}
        >
          {/* Grass Pattern */}
          <div className="absolute inset-0 opacity-5 pointer-events-none" 
               style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '40px 40px' }} />

          {/* GOM (Safe Zone) */}
          <div 
            className="absolute bg-emerald-500/20 border-4 border-dashed border-emerald-500/40 rounded-2xl flex items-center justify-center"
            style={{ width: GOM_SIZE, height: GOM_SIZE, left: GOM_POS.x, top: GOM_POS.y }}
          >
            <div className="text-center">
              <Home className="w-8 h-8 text-emerald-500 mx-auto mb-1" />
              <span className="text-xs font-black text-emerald-500">GOM</span>
            </div>
          </div>

          {/* Entities */}
          <AnimatePresence>
            {entities.map(e => (
              e.status !== 'saved' && (
                <motion.div
                  key={e.id}
                  initial={{ scale: 0 }}
                  animate={{ 
                    scale: e.status === 'caught' ? 0.8 : 1, 
                    opacity: e.status === 'caught' ? 0.4 : 1,
                    x: e.x - (e.type === 'sheep' ? SHEEP_RADIUS : WOLF_RADIUS), 
                    y: e.y - (e.type === 'sheep' ? SHEEP_RADIUS : WOLF_RADIUS) 
                  }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={{ type: 'spring', damping: 15 }}
                  className={`absolute flex items-center justify-center rounded-full shadow-lg ${
                    e.type === 'sheep' 
                      ? (e.status === 'caught' ? 'bg-red-900/50 border-2 border-red-500' : 'bg-white') 
                      : 'bg-red-600'
                  }`}
                  style={{ 
                    width: (e.type === 'sheep' ? SHEEP_RADIUS : WOLF_RADIUS) * 2, 
                    height: (e.type === 'sheep' ? SHEEP_RADIUS : WOLF_RADIUS) * 2,
                    zIndex: e.status === 'caught' ? 5 : 10
                  }}
                >
                  {e.type === 'sheep' ? (
                    <span className="text-xs">{e.status === 'caught' ? '💀' : '🐑'}</span>
                  ) : (
                    <span className="text-sm">🐺</span>
                  )}
                </motion.div>
              )
            ))}
          </AnimatePresence>

          {/* Shepherd (Player) */}
          <motion.div
            animate={{ x: dogPos.x - DOG_RADIUS, y: dogPos.y - DOG_RADIUS, scale: isBarking ? 1.3 : 1 }}
            className="absolute w-[60px] h-[60px] bg-emerald-500 rounded-full flex items-center justify-center shadow-xl z-20 border-4 border-emerald-400"
          >
            <User className="text-white w-8 h-8" />
            {isBarking && (
              <motion.div 
                initial={{ scale: 0.8, opacity: 0.5 }}
                animate={{ scale: 2.5, opacity: 0 }}
                className="absolute inset-0 bg-emerald-400 rounded-full"
              />
            )}
          </motion.div>
        </div>

        {/* Status Overlays - Keep these outside the scaled div for better readability on mobile */}
        <div className="absolute bottom-4 left-4 right-4 flex justify-between z-30 pointer-events-none">
          <div className="flex gap-2">
            <div className="bg-stone-900/80 backdrop-blur px-3 py-1.5 rounded-xl border border-stone-700">
              <p className="text-[8px] font-bold text-stone-500 uppercase">Kurtarılan</p>
              <p className="text-sm font-bold text-emerald-400">{savedCount}</p>
            </div>
            <div className="bg-stone-900/80 backdrop-blur px-3 py-1.5 rounded-xl border border-stone-700">
              <p className="text-[8px] font-bold text-stone-500 uppercase">Kayıp</p>
              <p className="text-sm font-bold text-red-400">{lostCount}</p>
            </div>
          </div>
        </div>

        {/* Game State Screens */}
        <AnimatePresence>
          {gameState === 'START' && (
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 bg-stone-900/95 backdrop-blur-md z-50 flex flex-center items-center justify-center p-6 md:p-12 text-center"
            >
              <div className="max-w-xs">
                <div className="w-20 h-20 md:w-24 md:h-24 bg-emerald-500 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-2xl border-4 border-emerald-400">
                  <User className="text-white w-10 h-10 md:w-12 md:h-12" />
                </div>
                <h2 className="text-2xl md:text-3xl font-black mb-2 tracking-tighter uppercase">ŞIVAN OL!</h2>
                <p className="text-stone-400 text-xs md:text-sm mb-8 font-medium">
                  Koyunları GOM alanına yönlendir. Islık çalarak (BOŞLUK) onları hızlandır!
                </p>
                <button 
                  onClick={() => initLevel(1)}
                  className="w-full bg-emerald-500 hover:bg-emerald-400 text-white font-black py-3 md:py-4 rounded-2xl shadow-lg shadow-emerald-500/20 transition-all active:scale-95 flex items-center justify-center gap-2"
                >
                  <Play className="w-5 h-5 fill-current" /> OYUNA BAŞLA
                </button>
              </div>
            </motion.div>
          )}

          {gameState === 'LEVEL_UP' && (
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 bg-emerald-900/95 backdrop-blur-md z-50 flex items-center justify-center p-6 md:p-12 text-center"
            >
              <div className="max-w-xs">
                <div className="w-16 h-16 md:w-20 md:h-20 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-6 shadow-xl">
                  <ChevronRight className="text-white w-8 h-8 md:w-10 md:h-10" />
                </div>
                <h2 className="text-2xl md:text-3xl font-black mb-2 tracking-tighter uppercase">SEVİYE TAMAMLANDI!</h2>
                <div className="bg-emerald-950/50 p-4 md:p-6 rounded-2xl mb-8 border border-emerald-500/20">
                  <p className="text-emerald-200/60 text-[10px] md:text-xs uppercase font-bold mb-1">Bu Seviyedeki Kayıp</p>
                  <p className="text-3xl md:text-4xl font-mono font-black text-white">{lostCount}</p>
                </div>
                <button 
                  onClick={() => { setLevel(l => l + 1); initLevel(level + 1); }}
                  className="w-full bg-white text-emerald-900 font-black py-3 md:py-4 rounded-2xl shadow-xl hover:bg-stone-100 transition-all active:scale-95 flex items-center justify-center gap-2"
                >
                  SIRADAKİ SEVİYE <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </motion.div>
          )}

          {gameState === 'GAMEOVER' && (
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 bg-red-950/90 backdrop-blur-sm z-50 flex items-center justify-center p-6 md:p-12 text-center"
            >
              <div>
                <ShieldAlert className="w-16 h-16 md:w-20 md:h-20 text-red-500 mx-auto mb-6" />
                <h2 className="text-3xl md:text-4xl font-black mb-2 tracking-tighter">SÜRÜ DAĞILDI!</h2>
                <p className="text-red-200/60 text-xs md:text-sm mb-8">Çok fazla koyun kaybettin...</p>
                <button 
                  onClick={() => { setLevel(1); initLevel(1); setScore(0); }}
                  className="bg-white text-red-900 font-black px-6 py-3 md:px-8 md:py-4 rounded-2xl shadow-xl hover:bg-stone-100 transition-all active:scale-95 flex items-center gap-2 mx-auto"
                >
                  <RotateCcw className="w-5 h-5" /> TEKRAR DENE
                </button>
              </div>
            </motion.div>
          )}

          {gameState === 'VICTORY' && (
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 bg-emerald-950/95 backdrop-blur-md z-50 flex items-center justify-center p-6 md:p-12 text-center"
            >
              <div className="max-w-sm">
                <img 
                  src={LOGO_URL} 
                  alt="Dernek Logo" 
                  className="w-24 md:w-32 h-auto mx-auto mb-4 md:mb-6"
                  referrerPolicy="no-referrer"
                />
                <h2 className="text-lg md:text-2xl font-bold text-emerald-400 mb-1 uppercase tracking-widest">İzmir Patnoslular Derneği'nin</h2>
                <h3 className="text-2xl md:text-4xl font-black mb-4 tracking-tighter uppercase text-white">Değerlendirmesi</h3>
                
                <div className="bg-emerald-900/50 p-4 md:p-6 rounded-3xl mb-6 md:mb-8 border border-emerald-500/20">
                  <h4 className="text-2xl md:text-3xl font-black text-yellow-400 mb-2 uppercase">{evaluation}</h4>
                  <p className="text-emerald-200/60 text-xs md:text-sm">
                    {totalLostInGame === 0 ? "Kusursuz bir başarı! Derneğimiz seninle gurur duyuyor." : "Sürüyü başarıyla GOM'a ulaştırdın."}
                  </p>
                </div>

                <div className="flex justify-center gap-4 md:gap-6 mb-8 md:mb-10">
                  <div className="text-center">
                    <p className="text-[8px] md:text-[10px] font-bold text-emerald-500 uppercase tracking-widest">Toplam Kayıp</p>
                    <p className="text-2xl md:text-3xl font-mono font-black text-white">{totalLostInGame}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-[8px] md:text-[10px] font-bold text-emerald-500 uppercase tracking-widest">Toplam Skor</p>
                    <p className="text-2xl md:text-3xl font-mono font-black text-white">{score}</p>
                  </div>
                </div>
                <button 
                  onClick={() => { setLevel(1); initLevel(1); setScore(0); }}
                  className="bg-white text-emerald-900 font-black px-8 py-4 md:px-10 md:py-5 rounded-2xl shadow-2xl hover:bg-stone-100 transition-all active:scale-95 uppercase tracking-widest text-sm md:text-base"
                >
                  YENİDEN BAŞLA
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Controls Info */}
      <div className="mt-6 md:mt-8 flex flex-wrap justify-center gap-4 md:gap-8 text-stone-500">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 md:w-8 md:h-8 bg-stone-800 rounded-lg flex items-center justify-center border border-stone-700">
              <Volume2 className="w-3.5 h-3.5 md:w-4 md:h-4" />
            </div>
            <p className="text-[10px] md:text-xs font-bold uppercase tracking-wider">Space / Tık: Islık</p>
          </div>
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 md:w-8 md:h-8 bg-stone-800 rounded-lg flex items-center justify-center border border-stone-700">
            <Info className="w-3.5 h-3.5 md:w-4 md:h-4" />
          </div>
          <p className="text-[10px] md:text-xs font-bold uppercase tracking-wider">Fare / Dokun: Hareket</p>
        </div>
      </div>
    </div>
  );
}
