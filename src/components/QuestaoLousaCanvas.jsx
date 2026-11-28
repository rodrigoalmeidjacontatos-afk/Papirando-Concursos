import React, { useRef, useState, useEffect, useCallback } from 'react';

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
  const isEraserStrokeRef = useRef(false);
  const eraserChangedDuringStrokeRef = useRef(false);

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
    // 1. Se a caneta (S-Pen) foi usada nos últimos 1800ms, o toque na tela é apoio da mão
    if (Date.now() - lastPenTimeRef.current < 1800) return true;
    // 2. Geometria do contato: a palma tem área de contato ampla (e.width ou e.height grandes)
    if ((e.width && e.width > 22) || (e.height && e.height > 22)) return true;
    return false;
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

    // Registra tempo da caneta para alimentar o palm rejection
    if (e.pointerType === 'pen' || e.pointerType === 'eraser') {
      lastPenTimeRef.current = Date.now();
    }

    // Rejeição da palma da mão (Palm Rejection)
    if (isPalmTouch(e)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    // Se o usuário colocou o modo "Dedo Rola", toques de dedo não desenham
    if (e.pointerType === 'touch' && !dedoDesenha) {
      return;
    }

    e.preventDefault();

    // Captura o ponteiro para evitar cancelamento do traço pelo sistema operacional
    try {
      e.target.setPointerCapture(e.pointerId);
      activePointerIdRef.current = e.pointerId;
    } catch (err) {}

    isDrawing.current = true;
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
    }

    // Rejeição da palma da mão (Palm Rejection)
    if (isPalmTouch(e)) {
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
      if (snapDist > 4 || !snapTimerRef.current) {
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

  const pararDesenho = (e) => {
    // Libera a captura do ponteiro
    if (activePointerIdRef.current !== null && e?.target?.hasPointerCapture?.(activePointerIdRef.current)) {
      try {
        e.target.releasePointerCapture(activePointerIdRef.current);
      } catch (err) {}
    }
    activePointerIdRef.current = null;

    if (!isDrawing.current) return;
    isDrawing.current = false;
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

      // Se clicou em uma ação interativa (ex: tesoura ou responder), limpa o ponto temporário
      if (clicouEmAcao) {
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
      }
    }

    pointsRef.current = [];
    isSnappedRef.current = false;
  };

  const handlePointerMoveCanvas = (e) => {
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
            onClick={() => setModo('caneta')}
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
            onClick={() => setModo('marca_texto')}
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
            onClick={() => setModo('borracha')}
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

          <div style={{ width: '1px', height: '18px', backgroundColor: '#555' }} />

          {/* Paleta de Cores */}
          {modo !== 'borracha' && (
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

          {/* Desfazer */}
          <button
            onClick={desfazer}
            disabled={historico.length === 0}
            style={{
              ...toolBtnStyle,
              opacity: historico.length === 0 ? 0.35 : 1,
              cursor: historico.length === 0 ? 'default' : 'pointer'
            }}
            title="Desfazer último traço"
          >
            ↩️
          </button>

          {/* Limpar Tudo */}
          <button
            onClick={limparTudo}
            disabled={!temDesenho}
            style={{
              ...toolBtnStyle,
              color: temDesenho ? '#FF5252' : '#666',
              cursor: temDesenho ? 'pointer' : 'default'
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
                onClick={onFechar}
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

        {/* CANVAS TEMPORÁRIO (TRAÇO ATIVO COM INTERAÇÃO DO USUÁRIO) */}
        <canvas
          ref={tempCanvasRef}
          onPointerDown={iniciarDesenho}
          onPointerMove={handlePointerMoveCanvas}
          onPointerUp={pararDesenho}
          onPointerCancel={pararDesenho}
          onPointerLeave={(e) => {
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
