import React, { useRef, useState, useEffect, useCallback } from 'react';

// Rastreamento global de S-Pen / Stylus na sessão (compartilhado entre todas as questões)
let globalPenDetected = (() => {
  try {
    return sessionStorage.getItem('papirando_spen_detected') === '1';
  } catch (e) {
    return false;
  }
})();
let globalPenAllowFinger = false;
const penListeners = new Set();

const notifyPenState = () => {
  penListeners.forEach((fn) => {
    try { fn(); } catch (e) {}
  });
};

const registerGlobalPenPresence = () => {
  if (!globalPenDetected) {
    globalPenDetected = true;
    try {
      sessionStorage.setItem('papirando_spen_detected', '1');
    } catch (e) {}
    notifyPenState();
  }
};

// Detecta hover ou toque da S-Pen em qualquer parte da janela (mesmo antes de abrir a lousa)
if (typeof window !== 'undefined' && !window.__papirandoSPenListenerAttached) {
  window.__papirandoSPenListenerAttached = true;
  const handleGlobalPointer = (ev) => {
    if (ev.pointerType === 'pen' || ev.pointerType === 'eraser') {
      registerGlobalPenPresence();
    }
  };
  window.addEventListener('pointerdown', handleGlobalPointer, { capture: true, passive: true });
  window.addEventListener('pointermove', handleGlobalPointer, { capture: true, passive: true });
  window.addEventListener('pointerover', handleGlobalPointer, { capture: true, passive: true });
}

/**
 * Componente QuestaoLousaCanvas (Versão 4.1: Alinhamento Travado ao Conteúdo)
 * - Envolve o conteúdo da questão (enunciado + alternativas + ações) em um container relativo próprio,
 *   mantendo a barra de ferramentas FORA desse container para que abrir/fechar a lousa NUNCA desloque os grifos.
 * - Preserva escala 1:1 ao redimensionar altura para evitar distorção vertical das anotações.
 * - Controle de Espessura da Caneta (1px a 8px) e Snap-to-Line automático (linha reta ao segurar 0.4s).
 */
export default function QuestaoLousaCanvas({ ativo, questaoId, onFechar, children }) {
  const areaRef = useRef(null);
  const mainCanvasRef = useRef(null); // Canvas permanente com todos os traços confirmados
  const tempCanvasRef = useRef(null); // Canvas temporário para o traço ativo
  const prevSizeRef = useRef({ width: 0, height: 0 });
  
  const CORES_DEFAULT = [
    { label: 'Amarelo', valor: '#FFD700' },
    { label: 'Verde', valor: '#00E676' },
    { label: 'Vermelho', valor: '#FF1744' },
    { label: 'Azul', valor: '#00B0FF' },
    { label: 'Branco', valor: '#FFFFFF' }
  ];

  // Recupera configurações salvas do usuário no localStorage
  const [modo, setModo] = useState(() => {
    try {
      const salvo = localStorage.getItem('papirando_lousa_modo');
      return (salvo === 'caneta' || salvo === 'marca_texto') ? salvo : 'caneta';
    } catch (e) {
      return 'caneta';
    }
  });

  const [cor, setCor] = useState(() => {
    try {
      return localStorage.getItem('papirando_lousa_cor') || '#FFD700';
    } catch (e) {
      return '#FFD700';
    }
  });

  const [espessuraCaneta, setEspessuraCaneta] = useState(() => {
    try {
      const salvo = localStorage.getItem('papirando_lousa_espessura');
      const num = Number(salvo);
      return (num >= 1 && num <= 8) ? num : 2;
    } catch (e) {
      return 2;
    }
  });

  const [espessuraBorracha, setEspessuraBorracha] = useState(() => {
    try {
      const salvo = localStorage.getItem('papirando_lousa_espessura_borracha');
      const num = Number(salvo);
      return (num >= 6 && num <= 60) ? num : 20;
    } catch (e) {
      return 20;
    }
  });

  const espessuraMarcaTexto = 18; // largura ideal para grifar linha de texto

  const [opacidadeMarcaTexto, setOpacidadeMarcaTexto] = useState(() => {
    try {
      const salvo = localStorage.getItem('papirando_lousa_opacidade');
      const num = Number(salvo);
      return (num >= 0.05 && num <= 0.45) ? num : 0.15;
    } catch (e) {
      return 0.15;
    }
  });

  const [cores, setCores] = useState(() => {
    try {
      const salvo = localStorage.getItem('papirando_lousa_paleta');
      if (salvo) {
        const parsed = JSON.parse(salvo);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return CORES_DEFAULT;
  });

  const [dedoDesenha] = useState(true);
  const [historico, setHistorico] = useState([]);
  const [temDesenho, setTemDesenho] = useState(false);
  const [borrachaAtivaViaBotao, setBorrachaAtivaViaBotao] = useState(false);
  const [linhaRetaAtiva, setLinhaRetaAtiva] = useState(false);
  const [cursorBorrachaPos, setCursorBorrachaPos] = useState(null); // Indicador visual em tempo real do tamanho da borracha
  
  // Ferramenta Laço / Seleção Livre (Mover, Redimensionar, Excluir)
  const [selecaoLaco, setSelecaoLaco] = useState(null);
  const [isDraggingSelecao, setIsDraggingSelecao] = useState(false);
  const dragStartRef = useRef({ clientX: 0, clientY: 0, origX: 0, origY: 0 });
  const resizeStartRef = useRef({ clientX: 0, clientY: 0, origW: 0, origH: 0, aspectRatio: 1 });
  
  const isDrawing = useRef(false);
  const startClientPos = useRef({ x: 0, y: 0 });
  const hasMoved = useRef(false);
  const pointsRef = useRef([]);
  const lastPos = useRef({ x: 0, y: 0 });
  const lastSnapCheckPos = useRef({ x: 0, y: 0 });
  const snapTimerRef = useRef(null);
  const isSnappedRef = useRef(false);
  
  // Controle de S-Pen e Palm Rejection
  const lastPenTimeRef = useRef(0);
  const activePointerIdRef = useRef(null);
  const activePointerTypeRef = useRef(null);
  const activeTouchIdsRef = useRef(new Set());
  const preTouchBackupRef = useRef(null); // Snapshot pré-toque para desfazer risco de palma caso a S-Pen chegue logo depois
  const isEraserStrokeRef = useRef(false);
  const eraserChangedDuringStrokeRef = useRef(false);
  const [penModeAtivo, setPenModeAtivo] = useState(() => globalPenDetected && !globalPenAllowFinger);

  useEffect(() => {
    const syncPen = () => {
      setPenModeAtivo(globalPenDetected && !globalPenAllowFinger);
    };
    penListeners.add(syncPen);
    return () => penListeners.delete(syncPen);
  }, []);

  // Sincroniza preferências do usuário no localStorage
  useEffect(() => {
    try {
      if (modo === 'caneta' || modo === 'marca_texto') {
        localStorage.setItem('papirando_lousa_modo', modo);
      }
    } catch (e) {}
  }, [modo]);

  useEffect(() => {
    try {
      localStorage.setItem('papirando_lousa_cor', cor);
    } catch (e) {}
  }, [cor]);

  useEffect(() => {
    try {
      localStorage.setItem('papirando_lousa_espessura', String(espessuraCaneta));
    } catch (e) {}
  }, [espessuraCaneta]);

  useEffect(() => {
    try {
      localStorage.setItem('papirando_lousa_espessura_borracha', String(espessuraBorracha));
    } catch (e) {}
  }, [espessuraBorracha]);

  useEffect(() => {
    try {
      localStorage.setItem('papirando_lousa_opacidade', String(opacidadeMarcaTexto));
    } catch (e) {}
  }, [opacidadeMarcaTexto]);

  useEffect(() => {
    try {
      localStorage.setItem('papirando_lousa_paleta', JSON.stringify(cores));
    } catch (e) {}
  }, [cores]);

  // Ao escolher uma nova cor no seletor, substitui a cor atualmente ativa na paleta
  const handleTrocarCor = (novaCorHex) => {
    if (!novaCorHex) return;
    const hex = novaCorHex.toUpperCase();
    setCor(hex);

    setCores(prev => {
      const idx = prev.findIndex(c => c.valor.toUpperCase() === cor.toUpperCase());
      if (idx !== -1) {
        const novo = [...prev];
        novo[idx] = { label: hex, valor: hex };
        return novo;
      }
      const novo = [...prev];
      novo[0] = { label: hex, valor: hex };
      return novo;
    });
  };

  // Limpa os canvases caso o componente seja reutilizado para outra questão
  useEffect(() => {
    const mainCanvas = mainCanvasRef.current;
    const tempCanvas = tempCanvasRef.current;
    if (mainCanvas) {
      const ctx = mainCanvas.getContext('2d');
      const rect = mainCanvas.getBoundingClientRect();
      if (ctx) ctx.clearRect(0, 0, rect.width || mainCanvas.width, rect.height || mainCanvas.height);
    }
    if (tempCanvas) {
      const ctx = tempCanvas.getContext('2d');
      const rect = tempCanvas.getBoundingClientRect();
      if (ctx) ctx.clearRect(0, 0, rect.width || tempCanvas.width, rect.height || tempCanvas.height);
    }
    setHistorico([]);
    setTemDesenho(false);
    setSelecaoLaco(null);
  }, [questaoId]);

  // Ajusta o tamanho de ambos os canvases preservando a proporção exata sem esticar na vertical
  const redimensionarCanvas = useCallback(() => {
    const mainCanvas = mainCanvasRef.current;
    const tempCanvas = tempCanvasRef.current;
    const container = areaRef.current;
    if (!mainCanvas || !tempCanvas || !container) return;

    const rect = container.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const oldW = prevSizeRef.current.width;
    const oldH = prevSizeRef.current.height;

    // Se a dimensão lógica não mudou, não recria o buffer (evita perda de qualidade/flicker)
    if (
      Math.abs(rect.width - oldW) < 0.5 &&
      Math.abs(rect.height - oldH) < 0.5 &&
      mainCanvas.width > 0
    ) {
      return;
    }

    let imagemSalva = null;
    if (mainCanvas.width > 0 && mainCanvas.height > 0 && oldW > 0 && oldH > 0) {
      try {
        imagemSalva = mainCanvas.toDataURL();
      } catch (e) {
        // Ignora
      }
    }

    const dpr = window.devicePixelRatio || 1;

    [mainCanvas, tempCanvas].forEach(c => {
      c.width = rect.width * dpr;
      c.height = rect.height * dpr;
      c.style.width = `${rect.width}px`;
      c.style.height = `${rect.height}px`;

      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.scale(dpr, dpr);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.clearRect(0, 0, rect.width, rect.height);
      }
    });

    prevSizeRef.current = { width: rect.width, height: rect.height };

    // Restaura o desenho salvo mantendo escala 1:1 (ou proporcional apenas se a largura mudou)
    if (imagemSalva) {
      const img = new Image();
      img.onload = () => {
        const ctx = mainCanvas.getContext('2d');
        if (!ctx) return;
        const scaleX = oldW > 0 ? rect.width / oldW : 1;
        ctx.drawImage(img, 0, 0, oldW * scaleX, oldH * scaleX);
      };
      img.src = imagemSalva;
    }
  }, []);

  useEffect(() => {
    redimensionarCanvas();
    window.addEventListener('resize', redimensionarCanvas);

    let ro = null;
    if (typeof ResizeObserver !== 'undefined' && areaRef.current) {
      ro = new ResizeObserver(() => redimensionarCanvas());
      ro.observe(areaRef.current);
    }

    return () => {
      window.removeEventListener('resize', redimensionarCanvas);
      if (ro) ro.disconnect();
      clearTimeout(snapTimerRef.current);
    };
  }, [redimensionarCanvas]);

  // Garante redimensionamento imediato ao ativar a lousa caso o container estivesse oculto
  useEffect(() => {
    if (ativo) {
      redimensionarCanvas();
    }
  }, [ativo, redimensionarCanvas]);

  const salvarSnapshot = () => {
    const mainCanvas = mainCanvasRef.current;
    if (!mainCanvas) return;
    try {
      setHistorico(prev => [...prev.slice(-15), mainCanvas.toDataURL()]);
      setTemDesenho(true);
    } catch (e) {
      console.error(e);
    }
  };

  const getCoordenadas = (e) => {
    const tempCanvas = tempCanvasRef.current;
    if (!tempCanvas) return { x: 0, y: 0 };
    const rect = tempCanvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  };

  // Detecção avançada de Palm Rejection (Apoio da Palma da Mão no Tablet)
  const isPalmTouch = (e) => {
    if (e.pointerType !== 'touch') return false;
    // 1. Geometria do contato: palma/punho têm área mais larga que a ponta do dedo
    if ((e.width && e.width > 18) || (e.height && e.height > 18)) return true;
    // 2. Se a S-Pen já foi detectada na sessão (ou nos últimos 15s) e o dedo não foi liberado manualmente
    if (!globalPenAllowFinger) {
      if (globalPenDetected) return true;
      if (Date.now() - lastPenTimeRef.current < 15000) return true;
    }
    return false;
  };

  // Cancela traço em andamento de touch e reverte eventual risco recente de palma ao detectar a S-Pen
  const revertTouchPalmIfRecent = () => {
    if (isDrawing.current && activePointerTypeRef.current === 'touch') {
      isDrawing.current = false;
      activePointerTypeRef.current = null;
      clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
      pointsRef.current = [];
      isSnappedRef.current = false;
      const tempCanvas = tempCanvasRef.current;
      if (tempCanvas) {
        const tempCtx = tempCanvas.getContext('2d');
        const rect = tempCanvas.getBoundingClientRect();
        if (tempCtx) tempCtx.clearRect(0, 0, rect.width, rect.height);
      }
    }

    const backup = preTouchBackupRef.current;
    if (backup && Date.now() - backup.time < 2500) {
      preTouchBackupRef.current = null;
      const mainCanvas = mainCanvasRef.current;
      if (mainCanvas) {
        const mainCtx = mainCanvas.getContext('2d');
        const rect = mainCanvas.getBoundingClientRect();
        if (mainCtx) {
          mainCtx.clearRect(0, 0, rect.width, rect.height);
          if (backup.hadContent && backup.dataUrl) {
            const img = new Image();
            img.onload = () => {
              mainCtx.drawImage(img, 0, 0, rect.width, rect.height);
            };
            img.src = backup.dataUrl;
          }
        }
        if (typeof backup.histLen === 'number') {
          setHistorico(prev => prev.slice(0, backup.histLen));
        }
        setTemDesenho(Boolean(backup.hadContent));
      }
    }
  };

  // Detecção da S-Pen (Botão lateral, borracha e atalhos)
  const verificarBotaoSPen = (e) => {
    // 1. Tipo nativo de borracha W3C (em alguns drivers/stylus)
    if (e.pointerType === 'eraser') return true;

    // 2. Flags de botões múltiplos (e.buttons):
    // bit 2 (valor 2) = botão secundário / botão lateral da S-Pen / botão direito do mouse
    // bit 4 (valor 4) = botão do meio / auxiliar
    // bit 32 (valor 32) = borracha (eraser)
    if ((e.buttons & 2) !== 0 || (e.buttons & 32) !== 0 || (e.buttons & 4) !== 0) {
      return true;
    }

    // 3. Botão individual (pointerdown):
    // button 2 = secundário, button 5 = eraser, button 1 = meio
    if (e.button === 2 || e.button === 5 || e.button === 1) {
      return true;
    }

    return false;
  };

  const iniciarDesenho = (e) => {
    if (!ativo) return;

    // Se for caneta S-Pen / Stylus: registra globalmente e limpa qualquer risco recente da palma que apoiou antes
    if (e.pointerType === 'pen' || e.pointerType === 'eraser') {
      lastPenTimeRef.current = Date.now();
      registerGlobalPenPresence();
      revertTouchPalmIfRecent();
    }

    if (e.pointerType === 'touch') {
      activeTouchIdsRef.current.add(e.pointerId);

      // Multi-touch (palma + dedo) ou palma detectada -> rejeita e cancela traço touch em andamento
      if (activeTouchIdsRef.current.size > 1 || isPalmTouch(e)) {
        revertTouchPalmIfRecent();
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (!dedoDesenha) {
        e.preventDefault();
        return;
      }

      // Guarda snapshot antes do primeiro toque caso seja a palma apoiando instantes antes da S-Pen descer
      const mainCanvas = mainCanvasRef.current;
      try {
        preTouchBackupRef.current = {
          time: Date.now(),
          hadContent: temDesenho,
          dataUrl: temDesenho && mainCanvas ? mainCanvas.toDataURL() : null,
          histLen: historico.length
        };
      } catch (err) {}
    }

    e.preventDefault();

    // Captura o ponteiro para evitar cancelamento do traço pelo sistema operacional
    try {
      e.target.setPointerCapture(e.pointerId);
      activePointerIdRef.current = e.pointerId;
    } catch (err) {}

    // Se havia uma seleção de laço aberta e o usuário tocou fora dela, apenas fixa e desmarca (comportamento tradicional)
    if (selecaoLaco) {
      confirmarSelecaoLaco();
      if (modo === 'laco') {
        return;
      }
    }

    isDrawing.current = true;
    activePointerTypeRef.current = e.pointerType;
    startClientPos.current = { x: e.clientX, y: e.clientY };
    hasMoved.current = false;
    isSnappedRef.current = false;
    setLinhaRetaAtiva(false);
    clearTimeout(snapTimerRef.current);
    snapTimerRef.current = null;

    const isSPenButton = verificarBotaoSPen(e);
    const modoEfetivo = (isSPenButton || modo === 'borracha') ? 'borracha' : modo;
    isEraserStrokeRef.current = modoEfetivo === 'borracha';
    eraserChangedDuringStrokeRef.current = false;

    if (isSPenButton !== borrachaAtivaViaBotao) {
      setBorrachaAtivaViaBotao(isSPenButton);
    }

    const pos = getCoordenadas(e);
    lastPos.current = pos;
    lastSnapCheckPos.current = pos;
    pointsRef.current = [pos];

    if (modoEfetivo === 'borracha') {
      setCursorBorrachaPos(pos);
      const mainCanvas = mainCanvasRef.current;
      if (!mainCanvas) return;
      const ctx = mainCanvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, espessuraBorracha / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      eraserChangedDuringStrokeRef.current = true;
    } else {
      renderizarTracoAtivo(modoEfetivo);
    }
  };

  const renderizarTracoAtivo = (modoEfetivo) => {
    const tempCanvas = tempCanvasRef.current;
    if (!tempCanvas) return;
    const ctx = tempCanvas.getContext('2d');
    if (!ctx) return;

    const rect = tempCanvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);

    const pts = pointsRef.current;
    if (pts.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Desenho do contorno do Laço / Seleção Livre (tracejado fino limpo, sem preenchimento piscando)
    if (modoEfetivo === 'laco') {
      if (pts.length > 1) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1.0;
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.5;

        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (modoEfetivo === 'marca_texto') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = opacidadeMarcaTexto;
      ctx.strokeStyle = cor;
      ctx.lineWidth = espessuraMarcaTexto;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1.0;
      ctx.strokeStyle = cor;
      ctx.lineWidth = espessuraCaneta;
    }

    if (isSnappedRef.current && pts.length >= 2) {
      const start = pts[0];
      let end = lastPos.current;

      const dx = Math.abs(end.x - start.x);
      const dy = Math.abs(end.y - start.y);
      if (dx > 25 && dy / dx < 0.22) {
        end = { x: end.x, y: start.y };
      }

      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = cor;
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);

      for (let i = 1; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        const midY = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }

      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.stroke();
    }

    ctx.restore();
  };

  const desenhar = (e) => {
    if (!isDrawing.current || !ativo) return;

    if (e.pointerType === 'pen' || e.pointerType === 'eraser') {
      lastPenTimeRef.current = Date.now();
      registerGlobalPenPresence();
      revertTouchPalmIfRecent();
    }

    // Ignora se outro ponteiro que não iniciou o traço estiver movendo
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) {
      return;
    }

    // Rejeição da palma da mão (Palm Rejection)
    if (e.pointerType === 'touch' && (activeTouchIdsRef.current.size > 1 || isPalmTouch(e))) {
      revertTouchPalmIfRecent();
      e.preventDefault();
      return;
    }

    if (e.pointerType === 'touch' && !dedoDesenha) return;

    e.preventDefault();

    const distMoved = Math.hypot(e.clientX - startClientPos.current.x, e.clientY - startClientPos.current.y);
    if (distMoved > 6) {
      hasMoved.current = true;
    }

    const isSPenButton = verificarBotaoSPen(e);
    if (isSPenButton !== borrachaAtivaViaBotao) {
      setBorrachaAtivaViaBotao(isSPenButton);
    }
    const modoEfetivo = (isSPenButton || modo === 'borracha') ? 'borracha' : modo;

    // Se o usuário apertou o botão da S-Pen no meio do traço para apagar:
    if (modoEfetivo === 'borracha' && !isEraserStrokeRef.current) {
      isEraserStrokeRef.current = true;
      // Limpa qualquer risco que estava no canvas temporário
      const tempCanvas = tempCanvasRef.current;
      if (tempCanvas) {
        const tempCtx = tempCanvas.getContext('2d');
        const rect = tempCanvas.getBoundingClientRect();
        tempCtx.clearRect(0, 0, rect.width, rect.height);
      }
      pointsRef.current = [];
    }

    const eventos = (typeof e.getCoalescedEvents === 'function') ? e.getCoalescedEvents() : [e];

    if (modoEfetivo === 'borracha') {
      const mainCanvas = mainCanvasRef.current;
      if (!mainCanvas) return;
      const ctx = mainCanvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = espessuraBorracha;

      for (let i = 0; i < eventos.length; i++) {
        const pos = getCoordenadas(eventos[i]);
        ctx.beginPath();
        ctx.moveTo(lastPos.current.x, lastPos.current.y);
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
        lastPos.current = pos;
      }
      ctx.restore();
      eraserChangedDuringStrokeRef.current = true;
      setCursorBorrachaPos(lastPos.current);
    } else {
      for (let i = 0; i < eventos.length; i++) {
        const pos = getCoordenadas(eventos[i]);
        lastPos.current = pos;
        if (!isSnappedRef.current) {
          pointsRef.current.push(pos);
        }
      }

      renderizarTracoAtivo(modoEfetivo);

      const snapDist = Math.hypot(
        lastPos.current.x - lastSnapCheckPos.current.x,
        lastPos.current.y - lastSnapCheckPos.current.y
      );
      if (modoEfetivo !== 'laco' && (snapDist > 4 || !snapTimerRef.current)) {
        lastSnapCheckPos.current = lastPos.current;
        clearTimeout(snapTimerRef.current);
        if (hasMoved.current && pointsRef.current.length > 3 && !isSnappedRef.current) {
          snapTimerRef.current = setTimeout(() => {
            if (!isDrawing.current) return;
            isSnappedRef.current = true;
            setLinhaRetaAtiva(true);
            renderizarTracoAtivo(modoEfetivo);
          }, 400);
        }
      }
    }
  };

  // Fixa a seleção do Laço no canvas principal na posição e tamanho atuais
  const confirmarSelecaoLaco = useCallback(() => {
    if (!selecaoLaco) return;
    const mainCanvas = mainCanvasRef.current;
    if (mainCanvas && selecaoLaco.canvas) {
      const ctx = mainCanvas.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.drawImage(selecaoLaco.canvas, selecaoLaco.x, selecaoLaco.y, selecaoLaco.width, selecaoLaco.height);
        ctx.restore();
        salvarSnapshot();
      }
    }
    setSelecaoLaco(null);
  }, [selecaoLaco]);

  // Cancela a seleção do Laço e devolve o desenho para a posição/tamanho originais
  const cancelarSelecaoLaco = useCallback(() => {
    if (!selecaoLaco) return;
    const mainCanvas = mainCanvasRef.current;
    if (mainCanvas && selecaoLaco.canvas) {
      const ctx = mainCanvas.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.drawImage(
          selecaoLaco.canvas,
          selecaoLaco.origemX,
          selecaoLaco.origemY,
          selecaoLaco.origemW,
          selecaoLaco.origemH
        );
        ctx.restore();
      }
    }
    setSelecaoLaco(null);
  }, [selecaoLaco]);

  // Exclui o trecho selecionado pelo Laço
  const excluirSelecaoLaco = useCallback(() => {
    if (!selecaoLaco) return;
    salvarSnapshot();
    setSelecaoLaco(null);
  }, [selecaoLaco]);

  // Ao fechar a lousa, garante que qualquer seleção pendente seja fixada
  useEffect(() => {
    if (!ativo && selecaoLaco) {
      confirmarSelecaoLaco();
    }
  }, [ativo, selecaoLaco, confirmarSelecaoLaco]);

  // Atalhos de teclado tradicionais quando há seleção ativa (Delete/Backspace exclui, Esc cancela, Enter fixa)
  useEffect(() => {
    if (!ativo || !selecaoLaco) return;
    const onKeyDown = (e) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        excluirSelecaoLaco();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancelarSelecaoLaco();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        confirmarSelecaoLaco();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ativo, selecaoLaco, excluirSelecaoLaco, cancelarSelecaoLaco, confirmarSelecaoLaco]);

  // Troca de ferramenta confirmando eventual seleção aberta do Laço
  const trocarModo = (novoModo) => {
    if (selecaoLaco) {
      confirmarSelecaoLaco();
    }
    setModo(novoModo);
  };

  // Recorta os pixels dentro do polígono desenhado pelo Laço e cria a caixa de transformação
  const processarLaco = () => {
    const pts = pointsRef.current;
    const mainCanvas = mainCanvasRef.current;
    const tempCanvas = tempCanvasRef.current;

    if (tempCanvas) {
      const tempCtx = tempCanvas.getContext('2d');
      const rect = tempCanvas.getBoundingClientRect();
      tempCtx.clearRect(0, 0, rect.width, rect.height);
    }
    pointsRef.current = [];
    isSnappedRef.current = false;

    if (!mainCanvas || pts.length < 5) return;

    const rect = mainCanvas.getBoundingClientRect();
    const minX = Math.max(0, Math.floor(Math.min(...pts.map(p => p.x))));
    const minY = Math.max(0, Math.floor(Math.min(...pts.map(p => p.y))));
    const maxX = Math.min(Math.floor(rect.width), Math.ceil(Math.max(...pts.map(p => p.x))));
    const maxY = Math.min(Math.floor(rect.height), Math.ceil(Math.max(...pts.map(p => p.y))));
    const selW = maxX - minX;
    const selH = maxY - minY;

    if (selW < 10 || selH < 10) return;

    const mainCtx = mainCanvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    // Cria canvas temporário com o recorte exato do polígono do laço
    const clipCanvas = document.createElement('canvas');
    clipCanvas.width = Math.max(1, Math.round(selW * dpr));
    clipCanvas.height = Math.max(1, Math.round(selH * dpr));
    const clipCtx = clipCanvas.getContext('2d');
    clipCtx.scale(dpr, dpr);

    clipCtx.beginPath();
    clipCtx.moveTo(pts[0].x - minX, pts[0].y - minY);
    for (let i = 1; i < pts.length; i++) {
      clipCtx.lineTo(pts[i].x - minX, pts[i].y - minY);
    }
    clipCtx.closePath();
    clipCtx.clip();
    clipCtx.drawImage(mainCanvas, -minX, -minY, rect.width, rect.height);

    // Encontra a caixa justa (tight bounding box) dos pixels realmente desenhados dentro do laço
    let clipData;
    try {
      clipData = clipCtx.getImageData(0, 0, clipCanvas.width, clipCanvas.height);
    } catch (err) {
      return;
    }

    const cw = clipCanvas.width;
    const ch = clipCanvas.height;
    let pxMinX = cw;
    let pxMinY = ch;
    let pxMaxX = -1;
    let pxMaxY = -1;

    for (let y = 0; y < ch; y++) {
      const rowOffset = y * cw * 4;
      for (let x = 0; x < cw; x++) {
        if (clipData.data[rowOffset + x * 4 + 3] > 8) {
          if (x < pxMinX) pxMinX = x;
          if (x > pxMaxX) pxMaxX = x;
          if (y < pxMinY) pxMinY = y;
          if (y > pxMaxY) pxMaxY = y;
        }
      }
    }

    if (pxMaxX < pxMinX || pxMaxY < pxMinY) {
      // Nenhum traço encontrado dentro do laço
      return;
    }

    const pad = 4;
    const relCssX = Math.max(0, Math.floor(pxMinX / dpr) - pad);
    const relCssY = Math.max(0, Math.floor(pxMinY / dpr) - pad);
    const relCssMaxX = Math.min(selW, Math.ceil(pxMaxX / dpr) + pad);
    const relCssMaxY = Math.min(selH, Math.ceil(pxMaxY / dpr) + pad);
    const tightW = Math.max(12, relCssMaxX - relCssX);
    const tightH = Math.max(12, relCssMaxY - relCssY);
    const tightX = minX + relCssX;
    const tightY = minY + relCssY;

    const offCanvas = document.createElement('canvas');
    offCanvas.width = Math.max(1, Math.round(tightW * dpr));
    offCanvas.height = Math.max(1, Math.round(tightH * dpr));
    const offCtx = offCanvas.getContext('2d');
    offCtx.scale(dpr, dpr);
    offCtx.drawImage(clipCanvas, -relCssX, -relCssY, selW, selH);

    // Salva estado antes de remover os pixels originais para permitir desfazer
    salvarSnapshot();

    // Remove o conteúdo original dentro do polígono do laço no mainCanvas
    mainCtx.save();
    mainCtx.globalCompositeOperation = 'destination-out';
    mainCtx.beginPath();
    mainCtx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      mainCtx.lineTo(pts[i].x, pts[i].y);
    }
    mainCtx.closePath();
    mainCtx.fill();
    mainCtx.restore();

    setSelecaoLaco({
      canvas: offCanvas,
      x: tightX,
      y: tightY,
      width: tightW,
      height: tightH,
      origemX: tightX,
      origemY: tightY,
      origemW: tightW,
      origemH: tightH,
      dataUrl: offCanvas.toDataURL()
    });
  };

  // Arrastar caixa de seleção do Laço (Mover)
  const iniciarArrastoSelecao = (e) => {
    if (!selecaoLaco) return;
    e.stopPropagation();
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}

    setIsDraggingSelecao(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      origX: selecaoLaco.x,
      origY: selecaoLaco.y
    };

    const onMove = (ev) => {
      ev.preventDefault();
      const dx = ev.clientX - dragStartRef.current.clientX;
      const dy = ev.clientY - dragStartRef.current.clientY;
      setSelecaoLaco(prev => prev ? ({
        ...prev,
        x: Math.round(dragStartRef.current.origX + dx),
        y: Math.round(dragStartRef.current.origY + dy)
      }) : null);
    };

    const onUp = () => {
      setIsDraggingSelecao(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Puxar qualquer uma das 4 alças dos cantos ('tl' | 'tr' | 'bl' | 'br') para aumentar ou diminuir proporcionalmente
  const iniciarRedimensionarSelecao = (e, corner = 'br') => {
    if (!selecaoLaco) return;
    e.stopPropagation();
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}

    resizeStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      origX: selecaoLaco.x,
      origY: selecaoLaco.y,
      origW: selecaoLaco.width,
      origH: selecaoLaco.height,
      aspectRatio: selecaoLaco.width / Math.max(1, selecaoLaco.height),
      corner
    };

    const signX = (corner === 'tr' || corner === 'br') ? 1 : -1;
    const signY = (corner === 'bl' || corner === 'br') ? 1 : -1;

    const onMove = (ev) => {
      ev.preventDefault();
      const { clientX, clientY, origX, origY, origW, origH, aspectRatio } = resizeStartRef.current;
      const dx = (ev.clientX - clientX) * signX;
      const dy = (ev.clientY - clientY) * signY;
      const diagLen2 = Math.max(1, origW * origW + origH * origH);
      const deltaScale = (dx * origW + dy * origH) / diagLen2;
      const minScale = 16 / Math.max(1, Math.min(origW, origH));
      const scale = Math.max(minScale, Math.min(5, 1 + deltaScale));

      const newW = Math.max(16, Math.round(origW * scale));
      const newH = Math.max(16, Math.round(newW / aspectRatio));

      // Mantém o canto oposto ancorado fixo no lugar
      const newX = signX < 0 ? Math.round(origX + (origW - newW)) : origX;
      const newY = signY < 0 ? Math.round(origY + (origH - newH)) : origY;

      setSelecaoLaco(prev => prev ? ({
        ...prev,
        x: newX,
        y: newY,
        width: newW,
        height: newH
      }) : null);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const pararDesenho = (e) => {
    if (e?.pointerType === 'touch') {
      activeTouchIdsRef.current.delete(e.pointerId);
    }

    // Libera a captura do ponteiro
    if (activePointerIdRef.current !== null && e?.target?.hasPointerCapture?.(activePointerIdRef.current)) {
      try {
        e.target.releasePointerCapture(activePointerIdRef.current);
      } catch (err) {}
    }

    // Evita que outro ponteiro paralelo encerre um traço ativo da S-Pen
    if (activePointerIdRef.current !== null && e?.pointerId !== undefined && e.pointerId !== activePointerIdRef.current) {
      return;
    }
    activePointerIdRef.current = null;

    if (!isDrawing.current) return;
    isDrawing.current = false;
    const endedPointerType = activePointerTypeRef.current;
    activePointerTypeRef.current = null;
    clearTimeout(snapTimerRef.current);
    snapTimerRef.current = null;

    if (borrachaAtivaViaBotao) {
      setBorrachaAtivaViaBotao(false);
    }
    if (linhaRetaAtiva) {
      setLinhaRetaAtiva(false);
    }

    const mainCanvas = mainCanvasRef.current;
    const tempCanvas = tempCanvasRef.current;

    // Se foi um traço de borracha, salva snapshot para permitir Desfazer e NUNCA clica em nada!
    if (isEraserStrokeRef.current) {
      isEraserStrokeRef.current = false;
      if (tempCanvas) {
        const tempCtx = tempCanvas.getContext('2d');
        const rect = tempCanvas.getBoundingClientRect();
        tempCtx.clearRect(0, 0, rect.width, rect.height);
      }
      pointsRef.current = [];
      if (eraserChangedDuringStrokeRef.current) {
        salvarSnapshot();
      }
      return;
    }

    // Se estava usando o Laço e arrastou, recorta a região selecionada
    if (modo === 'laco' && hasMoved.current) {
      processarLaco();
      return;
    }

    // Se foi um toque no mesmo ponto (sem arrastar):
    if (!hasMoved.current && e) {
      // Se for apoio acidental da mão ou palma, descarta imediatamente
      if (isPalmTouch(e)) {
        if (tempCanvas) {
          const tempCtx = tempCanvas.getContext('2d');
          const rect = tempCanvas.getBoundingClientRect();
          tempCtx.clearRect(0, 0, rect.width, rect.height);
        }
        pointsRef.current = [];
        return;
      }

      // Verifica se o toque atingiu um botão ou elemento de ação interativo
      // (ex: Botão da Tesoura, Botão Responder, ou a letra redonda da alternativa [data-alt-letter="true"])
      let clicouEmAcao = false;
      if (tempCanvas && mainCanvas) {
        tempCanvas.style.pointerEvents = 'none';
        mainCanvas.style.pointerEvents = 'none';
        const target = document.elementFromPoint(e.clientX, e.clientY);
        tempCanvas.style.pointerEvents = 'auto';
        mainCanvas.style.pointerEvents = 'none';

        if (target) {
          const clickable = target.closest('button, [data-alt-letter="true"], input, a');
          if (clickable) {
            clickable.click();
            clicouEmAcao = true;
          }
        }
      }

      // Se clicou em ação ou está no modo Laço, limpa apenas o buffer temporário (nunca desenha ponto azul do laço)
      if (clicouEmAcao || modo === 'laco') {
        if (tempCanvas) {
          const tempCtx = tempCanvas.getContext('2d');
          const rect = tempCanvas.getBoundingClientRect();
          tempCtx.clearRect(0, 0, rect.width, rect.height);
        }
        pointsRef.current = [];
        isSnappedRef.current = false;
        return;
      }

      // CASO CONTRÁRIO: Foi um ponto final, pingo no 'i', acento ou toque da caneta!
      // GRAVA O PONTO NO CANVAS PRINCIPAL para não desaparecer nem selecionar a alternativa!
      if (mainCanvas && tempCanvas && pointsRef.current.length > 0) {
        const mainCtx = mainCanvas.getContext('2d');
        const tempCtx = tempCanvas.getContext('2d');
        const rect = mainCanvas.getBoundingClientRect();

        mainCtx.drawImage(tempCanvas, 0, 0, rect.width, rect.height);
        tempCtx.clearRect(0, 0, rect.width, rect.height);
        salvarSnapshot();
        if (endedPointerType === 'touch' && preTouchBackupRef.current) {
          preTouchBackupRef.current.time = Date.now();
        }
      }

      pointsRef.current = [];
      isSnappedRef.current = false;
      return;
    }

    if (mainCanvas && tempCanvas) {
      const mainCtx = mainCanvas.getContext('2d');
      const tempCtx = tempCanvas.getContext('2d');
      const rect = mainCanvas.getBoundingClientRect();

      if (pointsRef.current.length > 0) {
        mainCtx.drawImage(tempCanvas, 0, 0, rect.width, rect.height);
        tempCtx.clearRect(0, 0, rect.width, rect.height);
        salvarSnapshot();
        if (endedPointerType === 'touch' && preTouchBackupRef.current) {
          preTouchBackupRef.current.time = Date.now();
        }
      }
    }

    pointsRef.current = [];
    isSnappedRef.current = false;
  };

  const handlePointerMoveCanvas = (e) => {
    if (e.pointerType === 'pen' || e.pointerType === 'eraser') {
      lastPenTimeRef.current = Date.now();
      registerGlobalPenPresence();
      revertTouchPalmIfRecent();
    }
    const isSPenButton = verificarBotaoSPen(e);
    const modoEfetivo = (isSPenButton || modo === 'borracha') ? 'borracha' : modo;
    if (modoEfetivo === 'borracha') {
      const pos = getCoordenadas(e);
      setCursorBorrachaPos(pos);
    } else if (cursorBorrachaPos) {
      setCursorBorrachaPos(null);
    }
    desenhar(e);
  };

  const desfazer = () => {
    if (selecaoLaco) {
      cancelarSelecaoLaco();
      return;
    }
    if (historico.length === 0) return;
    const mainCanvas = mainCanvasRef.current;
    if (!mainCanvas) return;
    const ctx = mainCanvas.getContext('2d');
    const rect = mainCanvas.getBoundingClientRect();

    const anterior = historico[historico.length - 1];
    setHistorico(prev => prev.slice(0, -1));

    ctx.clearRect(0, 0, rect.width, rect.height);
    if (anterior) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, rect.width, rect.height);
      };
      img.src = anterior;
    }
    if (historico.length <= 1) setTemDesenho(false);
  };

  const limparTudo = () => {
    setSelecaoLaco(null);
    const mainCanvas = mainCanvasRef.current;
    const tempCanvas = tempCanvasRef.current;
    if (!mainCanvas) return;

    const rect = mainCanvas.getBoundingClientRect();
    const mainCtx = mainCanvas.getContext('2d');
    salvarSnapshot();
    mainCtx.clearRect(0, 0, rect.width, rect.height);

    if (tempCanvas) {
      const tempCtx = tempCanvas.getContext('2d');
      tempCtx.clearRect(0, 0, rect.width, rect.height);
    }

    setTemDesenho(false);
  };

  return (
    <>
      {/* BARRA DE FERRAMENTAS FLUTUANTE MODERNA (Fora da área dos canvases para evitar deslocamento ao fechar) */}
      {ativo && (
        <div style={{
          position: 'sticky',
          top: '12px',
          zIndex: 45,
          backgroundColor: '#1E1E26F5',
          backdropFilter: 'blur(12px)',
          border: '1px solid #FFD700',
          borderRadius: '30px',
          padding: '6px 14px',
          margin: '10px auto 10px auto',
          maxWidth: 'fit-content',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          boxShadow: '0 8px 26px rgba(0,0,0,0.75)',
          animation: 'fadeIn 0.2s',
          userSelect: 'none',
          flexWrap: 'wrap',
          justifyContent: 'center'
        }}>
          {/* Caneta */}
          <button
            onClick={() => trocarModo('caneta')}
            style={{
              ...toolBtnStyle,
              backgroundColor: modo === 'caneta' && !borrachaAtivaViaBotao ? '#333345' : 'transparent',
              borderColor: modo === 'caneta' && !borrachaAtivaViaBotao ? cor : 'transparent',
              color: modo === 'caneta' && !borrachaAtivaViaBotao ? cor : '#AAA'
            }}
            title="Caneta (Rabiscar / Escrever)"
          >
            ✏️ Caneta
          </button>

          {/* Controle de Espessura da Caneta */}
          {modo === 'caneta' && (
            <div 
              style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '0 6px', backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: '12px' }}
              title="Espessura da Caneta (1px fina a 8px grossa)"
            >
              <span style={{ fontSize: '11px', color: '#BBB' }}>📏</span>
              <input
                type="range"
                min="1"
                max="8"
                step="1"
                value={espessuraCaneta}
                onChange={(e) => setEspessuraCaneta(Number(e.target.value))}
                style={{
                  width: '50px',
                  accentColor: cor,
                  cursor: 'pointer',
                  height: '4px'
                }}
              />
              <span style={{ fontSize: '11px', color: cor, fontWeight: 'bold', minWidth: '24px' }}>
                {espessuraCaneta}px
              </span>
            </div>
          )}

          {/* Marca-texto */}
          <button
            onClick={() => trocarModo('marca_texto')}
            style={{
              ...toolBtnStyle,
              backgroundColor: modo === 'marca_texto' && !borrachaAtivaViaBotao ? '#333345' : 'transparent',
              borderColor: modo === 'marca_texto' && !borrachaAtivaViaBotao ? cor : 'transparent',
              color: modo === 'marca_texto' && !borrachaAtivaViaBotao ? cor : '#AAA'
            }}
            title="Marca-Texto (Sublinhar com transparência suave e linha reta inteligente)"
          >
            🖍️ Marca-Texto
          </button>

          {/* Opacidade do Marca-Texto */}
          {modo === 'marca_texto' && (
            <div 
              style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '0 6px', backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: '12px' }}
              title="Ajuste a intensidade do Marca-Texto (5% a 45%)"
            >
              <span style={{ fontSize: '11px', color: '#BBB' }}>💧</span>
              <input
                type="range"
                min="5"
                max="45"
                step="1"
                value={Math.round(opacidadeMarcaTexto * 100)}
                onChange={(e) => setOpacidadeMarcaTexto(Number(e.target.value) / 100)}
                style={{
                  width: '50px',
                  accentColor: cor,
                  cursor: 'pointer',
                  height: '4px'
                }}
              />
              <span style={{ fontSize: '11px', color: cor, fontWeight: 'bold', minWidth: '28px' }}>
                {Math.round(opacidadeMarcaTexto * 100)}%
              </span>
            </div>
          )}

          {/* Indicador de Linha Reta / Régua */}
          {linhaRetaAtiva && (
            <span style={{ fontSize: '11px', color: '#00E676', fontWeight: 'bold', padding: '2px 6px', backgroundColor: 'rgba(0,230,118,0.15)', borderRadius: '8px' }}>
              📏 Reta
            </span>
          )}

          {/* Borracha */}
          <button
            onClick={() => trocarModo('borracha')}
            style={{
              ...toolBtnStyle,
              backgroundColor: (modo === 'borracha' || borrachaAtivaViaBotao) ? '#4A1525' : 'transparent',
              borderColor: (modo === 'borracha' || borrachaAtivaViaBotao) ? '#FF5252' : 'transparent',
              color: (modo === 'borracha' || borrachaAtivaViaBotao) ? '#FF5252' : '#AAA',
              boxShadow: borrachaAtivaViaBotao ? '0 0 10px #FF5252' : 'none'
            }}
            title="Borracha (No tablet Samsung, segure o botão na caneta S-Pen para apagar instantaneamente)"
          >
            🧹 {borrachaAtivaViaBotao ? 'Borracha (S-Pen)' : 'Borracha'}
          </button>

          {/* Controle de Tamanho da Borracha */}
          {(modo === 'borracha' || borrachaAtivaViaBotao) && (
            <div 
              style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '0 6px', backgroundColor: 'rgba(255, 82, 82, 0.12)', border: '1px solid rgba(255, 82, 82, 0.35)', borderRadius: '12px' }}
              title="Tamanho da Borracha (6px fina a 60px grossa)"
            >
              <span style={{ fontSize: '11px', color: '#FF5252' }}>📏</span>
              <input
                type="range"
                min="6"
                max="60"
                step="2"
                value={espessuraBorracha}
                onChange={(e) => setEspessuraBorracha(Number(e.target.value))}
                style={{
                  width: '50px',
                  accentColor: '#FF5252',
                  cursor: 'pointer',
                  height: '4px'
                }}
              />
              <span style={{ fontSize: '11px', color: '#FF5252', fontWeight: 'bold', minWidth: '28px' }}>
                {espessuraBorracha}px
              </span>
            </div>
          )}

          {/* Laço / Seleção Livre */}
          <button
            onClick={() => trocarModo('laco')}
            style={{
              ...toolBtnStyle,
              backgroundColor: modo === 'laco' && !borrachaAtivaViaBotao ? '#152538' : 'transparent',
              borderColor: modo === 'laco' && !borrachaAtivaViaBotao ? '#38BDF8' : 'transparent',
              color: modo === 'laco' && !borrachaAtivaViaBotao ? '#38BDF8' : '#AAA',
              boxShadow: modo === 'laco' && !borrachaAtivaViaBotao ? '0 0 10px rgba(56, 189, 248, 0.35)' : 'none'
            }}
            title="Seleção Livre (Laço): circule para mover, aumentar ou diminuir"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 22a5 5 0 0 1-2-4" />
              <path d="M3.3 14A6.8 6.8 0 0 1 2 10c0-4.4 4.5-8 10-8s10 3.6 10 8-4.5 8-10 8a12 12 0 0 1-5-1" strokeDasharray="3 3" />
              <circle cx="5" cy="18" r="2" />
            </svg>
            Laço
          </button>

          <div style={{ width: '1px', height: '18px', backgroundColor: '#555' }} />

          {/* Paleta de Cores */}
          {modo !== 'borracha' && modo !== 'laco' && (
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              {cores.map((c, i) => {
                const isSelected = cor.toUpperCase() === c.valor.toUpperCase();
                return (
                  <div
                    key={`${c.valor}-${i}`}
                    onClick={() => setCor(c.valor)}
                    style={{
                      width: '18px',
                      height: '18px',
                      borderRadius: '50%',
                      backgroundColor: c.valor,
                      cursor: 'pointer',
                      border: isSelected ? '2px solid #FFF' : '1px solid rgba(0,0,0,0.5)',
                      transform: isSelected ? 'scale(1.25)' : 'scale(1)',
                      boxShadow: isSelected ? `0 0 8px ${c.valor}` : 'none',
                      transition: 'transform 0.15s, box-shadow 0.15s'
                    }}
                    title={`Selecionar cor ${c.label || c.valor}`}
                  />
                );
              })}

              {/* Botão Seletor de Novas Cores (+) */}
              <label
                style={{
                  position: 'relative',
                  width: '20px',
                  height: '20px',
                  borderRadius: '50%',
                  background: 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1.5px solid #FFF',
                  marginLeft: '2px',
                  boxShadow: '0 0 5px rgba(0,0,0,0.6)'
                }}
                title="Escolher nova cor (substitui a cor selecionada na paleta)"
              >
                <input
                  type="color"
                  value={cor}
                  onChange={(e) => handleTrocarCor(e.target.value)}
                  style={{
                    opacity: 0,
                    width: '100%',
                    height: '100%',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    cursor: 'pointer'
                  }}
                />
                <span style={{ fontSize: '11px', fontWeight: '900', color: '#FFF', textShadow: '0 0 3px #000', lineHeight: 1 }}>+</span>
              </label>
            </div>
          )}

          <div style={{ width: '1px', height: '18px', backgroundColor: '#555' }} />

          {/* Indicador automático de Proteção contra Palma (aparece quando S-Pen é detectada) */}
          {globalPenDetected && (
            <button
              onClick={() => {
                globalPenAllowFinger = !globalPenAllowFinger;
                notifyPenState();
              }}
              style={{
                ...toolBtnStyle,
                backgroundColor: penModeAtivo ? 'rgba(56, 189, 248, 0.14)' : 'rgba(255, 193, 7, 0.14)',
                borderColor: penModeAtivo ? '#38BDF8' : '#FFC107',
                color: penModeAtivo ? '#38BDF8' : '#FFC107',
                fontSize: '11px'
              }}
              title={penModeAtivo ? "Proteção de palma ativa: apenas a S-Pen escreve (clique se quiser desenhar com o dedo)" : "Dedo liberado para desenhar (clique para bloquear a mão e usar só a S-Pen)"}
            >
              {penModeAtivo ? '🖊️ Só S-Pen' : '👆+🖊️ Dedo Livre'}
            </button>
          )}

          {/* Desfazer */}
          <button
            onClick={desfazer}
            disabled={!selecaoLaco && historico.length === 0}
            style={{
              ...toolBtnStyle,
              opacity: (!selecaoLaco && historico.length === 0) ? 0.35 : 1,
              cursor: (!selecaoLaco && historico.length === 0) ? 'default' : 'pointer'
            }}
            title="Desfazer último traço"
          >
            ↩️
          </button>

          {/* Limpar Tudo */}
          <button
            onClick={limparTudo}
            disabled={!temDesenho && !selecaoLaco}
            style={{
              ...toolBtnStyle,
              color: (temDesenho || selecaoLaco) ? '#FF5252' : '#666',
              cursor: (temDesenho || selecaoLaco) ? 'pointer' : 'default'
            }}
            title="Limpar todas as anotações desta questão"
          >
            🗑️ Limpar
          </button>

          {/* Fechar Modo Lousa */}
          {onFechar && (
            <>
              <div style={{ width: '1px', height: '18px', backgroundColor: '#555' }} />
              <button
                onClick={() => {
                  if (selecaoLaco) confirmarSelecaoLaco();
                  onFechar();
                }}
                style={{
                  ...toolBtnStyle,
                  backgroundColor: 'rgba(255,255,255,0.1)',
                  color: '#FFF',
                  padding: '4px 8px'
                }}
                title="Fechar barra de desenho (suas anotações continuam visíveis exatamente no lugar)"
              >
                ✕ Fechar
              </button>
            </>
          )}
        </div>
      )}

      {/* CONTAINER RELATIVO EXCLUSIVO DO CONTEÚDO + CANVASES */}
      <div 
        ref={areaRef} 
        onContextMenu={(e) => {
          if (ativo) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        style={{ 
          position: 'relative',
          userSelect: ativo ? 'none' : 'auto',
          WebkitUserSelect: ativo ? 'none' : 'auto',
          WebkitTouchCallout: ativo ? 'none' : 'auto'
        }}
      >
        <div style={{
          userSelect: ativo ? 'none' : 'auto',
          WebkitUserSelect: ativo ? 'none' : 'auto',
          WebkitTouchCallout: ativo ? 'none' : 'auto'
        }}>
          {children}
        </div>

        {/* CANVAS PRINCIPAL (DESENHOS PERMANENTES) */}
        <canvas
          ref={mainCanvasRef}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            zIndex: 15,
            pointerEvents: 'none',
            display: (ativo || temDesenho) ? 'block' : 'none',
            backgroundColor: 'transparent'
          }}
        />

        {/* INDICADOR VISUAL DO TAMANHO DA BORRACHA (Círculo guia em tempo real) */}
        {ativo && cursorBorrachaPos && (modo === 'borracha' || borrachaAtivaViaBotao) && (
          <div
            style={{
              position: 'absolute',
              left: `${cursorBorrachaPos.x}px`,
              top: `${cursorBorrachaPos.y}px`,
              width: `${espessuraBorracha}px`,
              height: `${espessuraBorracha}px`,
              transform: 'translate(-50%, -50%)',
              borderRadius: '50%',
              border: '2px solid rgba(255, 82, 82, 0.9)',
              backgroundColor: 'rgba(255, 82, 82, 0.22)',
              boxShadow: '0 0 8px rgba(255, 82, 82, 0.5), inset 0 0 4px rgba(0,0,0,0.3)',
              pointerEvents: 'none',
              zIndex: 35,
              transition: 'width 0.08s, height 0.08s'
            }}
          />
        )}

        {/* CAIXA DE SELEÇÃO TRADICIONAL (TRANSPARENTE, 4 CANTOS DE REDIMENSIONAMENTO, TOCAR FORA FIXA) */}
        {ativo && selecaoLaco && (
          <div
            onPointerDown={iniciarArrastoSelecao}
            style={{
              position: 'absolute',
              left: `${selecaoLaco.x}px`,
              top: `${selecaoLaco.y}px`,
              width: `${selecaoLaco.width}px`,
              height: `${selecaoLaco.height}px`,
              zIndex: 50,
              border: '1.5px dashed #38BDF8',
              backgroundColor: 'transparent',
              touchAction: 'none',
              userSelect: 'none',
              WebkitUserSelect: 'none',
              cursor: isDraggingSelecao ? 'grabbing' : 'move'
            }}
          >
            <img
              src={selecaoLaco.dataUrl}
              alt="Seleção livre"
              draggable={false}
              style={{
                width: '100%',
                height: '100%',
                display: 'block',
                pointerEvents: 'none'
              }}
            />

            {/* Ícone discreto de lixeira para apagar seleção (tocar fora já fixa naturalmente) */}
            <button
              onPointerDown={(e) => e.stopPropagation()}
              onClick={excluirSelecaoLaco}
              style={{
                position: 'absolute',
                ...(selecaoLaco.y < 34 ? { bottom: '-32px' } : { top: '-32px' }),
                right: '0px',
                background: '#1E1E26EE',
                border: '1px solid rgba(255, 82, 82, 0.5)',
                color: '#FF5252',
                borderRadius: '50%',
                width: '24px',
                height: '24px',
                fontSize: '12px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 2px 8px rgba(0,0,0,0.5)',
                zIndex: 55
              }}
              title="Apagar seleção (toque fora da caixa para fixar)"
            >
              🗑️
            </button>

            {/* 4 Alças tradicionais nos 4 cantos (aumentar/diminuir mantendo proporção) */}
            {[
              { id: 'tl', pos: { top: '-12px', left: '-12px' }, cursor: 'nwse-resize' },
              { id: 'tr', pos: { top: '-12px', right: '-12px' }, cursor: 'nesw-resize' },
              { id: 'bl', pos: { bottom: '-12px', left: '-12px' }, cursor: 'nesw-resize' },
              { id: 'br', pos: { bottom: '-12px', right: '-12px' }, cursor: 'nwse-resize' }
            ].map(handle => (
              <div
                key={handle.id}
                onPointerDown={(e) => iniciarRedimensionarSelecao(e, handle.id)}
                style={{
                  position: 'absolute',
                  ...handle.pos,
                  width: '24px',
                  height: '24px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: handle.cursor,
                  touchAction: 'none',
                  zIndex: 55
                }}
                title="Arraste para aumentar ou diminuir"
              >
                <div
                  style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '50%',
                    backgroundColor: '#FFF',
                    border: '2px solid #2196F3',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.6)'
                  }}
                />
              </div>
            ))}
          </div>
        )}

        {/* CANVAS TEMPORÁRIO (TRAÇO ATIVO COM INTERAÇÃO DO USUÁRIO) */}
        <canvas
          ref={tempCanvasRef}
          onPointerEnter={(e) => {
            if (e.pointerType === 'pen' || e.pointerType === 'eraser') {
              lastPenTimeRef.current = Date.now();
              registerGlobalPenPresence();
              revertTouchPalmIfRecent();
            }
          }}
          onPointerDown={iniciarDesenho}
          onPointerMove={handlePointerMoveCanvas}
          onPointerUp={pararDesenho}
          onPointerCancel={pararDesenho}
          onPointerLeave={(e) => {
            if (e?.pointerType === 'touch') {
              activeTouchIdsRef.current.delete(e.pointerId);
            }
            setCursorBorrachaPos(null);
            pararDesenho(e);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            zIndex: ativo ? 25 : 5,
            pointerEvents: ativo ? 'auto' : 'none',
            display: ativo ? 'block' : 'none',
            backgroundColor: 'transparent',
            cursor: ativo ? ((modo === 'borracha' || borrachaAtivaViaBotao) ? 'cell' : 'crosshair') : 'default',
            touchAction: 'none',
            userSelect: 'none',
            WebkitUserSelect: 'none',
            WebkitTouchCallout: 'none'
          }}
        />
      </div>
    </>
  );
}

const toolBtnStyle = {
  background: 'none',
  border: '1px solid transparent',
  borderRadius: '16px',
  padding: '4px 10px',
  fontSize: '12px',
  fontWeight: '600',
  color: '#AAA',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  transition: 'all 0.15s'
};
