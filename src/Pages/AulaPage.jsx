import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../services/supabase';
import LoadingScreen from '../components/LoadingScreen';
import { useAuth } from '../contexts/AuthContext';

// Mapeamento dos vídeos (SUBSTITUA PELOS SEUS IDs SE NECESSÁRIO)
// Agora usaremos preferencialmente o videoId que vem do banco de dados
const videosPorAula = {
  'projeto_caveira_portugues_aula1': 'Uph9feF6C38',
};

// Detecta iOS (iPhone/iPad) para usar iframe nativo em vez da API do YouTube
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

function AulaPage() {
  const { carreiraId, preparatorioId, disciplinaId, moduloId, aulaId } = useParams();
  const navigate = useNavigate();
  
  // Estados do Player
  const [player, setPlayer] = useState(null);
  const [playerReady, setPlayerReady] = useState(false);
  const [tempoAtual, setTempoAtual] = useState(0);
  const tempoAtualRef = useRef(0);
  useEffect(() => { tempoAtualRef.current = tempoAtual; }, [tempoAtual]);
  const [duracao, setDuracao] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [velocidade, setVelocidade] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [iosFullscreen, setIosFullscreen] = useState(false); // fullscreen CSS para iOS
  const [volume, setVolume] = useState(100);
  const [showControls, setShowControls] = useState(true);
  const [showIosControls, setShowIosControls] = useState(true); // Auto-hide for iOS controls
  const iosControlsTimeoutRef = useRef(null);
  const [isVolumeHovered, setIsVolumeHovered] = useState(false);
  const [muted, setMuted] = useState(false);
  const [isSeeking, setIsSeeking] = useState(false);
  const [hoverProgressTime, setHoverProgressTime] = useState(null);
  const [hoverProgressPos, setHoverProgressPos] = useState(0);
  const [isHoveringProgress, setIsHoveringProgress] = useState(false);

  // Estados de Dados
  // Auth vem do contexto global — sem re-verificar a cada montagem
  const { user, planoUsuario, isAdmin, dataExpiracao, preparatoriosLiberados, userName, authLoading, handleLogout: contextHandleLogout } = useAuth();
  const [temAcesso, setTemAcesso] = useState(true);
  
  // Novos Estados para a Barra Lateral
  const [disciplina, setDisciplina] = useState(null);
  const [listaDisciplinas, setListaDisciplinas] = useState([]); // Todas as disciplinas do curso
  const [modulo, setModulo] = useState(null);
  const [listaModulos, setListaModulos] = useState([]); // Lista de todos os módulos da disciplina
  const [listaAulas, setListaAulas] = useState([]);
  const [progressoAulas, setProgressoAulas] = useState({});
  const progressoAulasLoadedRef = useRef(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSubTab, setActiveSubTab] = useState('video'); // 'video', 'pdf'
  const [showModulosMenu, setShowModulosMenu] = useState(false);
  const [showDisciplinasMenu, setShowDisciplinasMenu] = useState(false);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);

  // Estados de navegação local (para explorar sem trocar o vídeo)
  const [browsingDisciplinaId, setBrowsingDisciplinaId] = useState(disciplinaId);
  const [browsingModuloId, setBrowsingModuloId] = useState(moduloId);
  const [browsingDisciplina, setBrowsingDisciplina] = useState(null);
  const [browsingModulo, setBrowsingModulo] = useState(null);
  const [anotacao, setAnotacao] = useState('');
  const [salvandoAnotacao, setSalvandoAnotacao] = useState(false);
  const [salvandoManual, setSalvandoManual] = useState(false);
  const [sidebarView, setSidebarView] = useState('main'); // 'main', 'disciplinas', 'modulos'
  const [sidebarSearchTerm, setSidebarSearchTerm] = useState('');
  const [progressoGeral, setProgressoGeral] = useState({ disciplinas: {}, modulos: {} });
  const [docsDoPreparatorio, setDocsDoPreparatorio] = useState([]);
  const [prepNome, setPrepNome] = useState('');
  const [prepLogo, setPrepLogo] = useState('');
  const [prepGratuito, setPrepGratuito] = useState(false);

  const [shortcutOsd, setShortcutOsd] = useState(null);
  const shortcutOsdTimerRef = useRef(null);
  const lastVolumeRef = useRef(100);
  const keydownActionsRef = useRef({});

  const timerRef = useRef(null);
  const progressIntervalRef = useRef(null);
  const playerInstanceRef = useRef(null);
  const playerRef = useRef(null);
  const containerRef = useRef(null);
  const iosIframeRef = useRef(null); // ref do iframe nativo para fullscreen no iOS
  const playerContainerRef = useRef(null); // Container imutável para não quebrar o React
  const hasResumedRef = useRef(false);
  const seekTimePendenteRef = useRef(0);
  const lastSaveTimeRef = useRef(0);
  const duracaoRef = useRef(0);
  const unmountSaveRef = useRef({ tempo: 0, duracao: 0, aulaId: null, userId: null });
  const velocidadeRef = useRef(1); // Ref para manter velocidade atualizada nos callbacks do player
  const prevVideoIdRef = useRef(null); // Ref para detectar troca de videoId
  const prevAulaIdRef = useRef(null);  // Ref para detectar troca de aulaId
  const hasEndedRef = useRef(false);   // Evita dupla-navegação quando vídeo termina
  const videoEndTimeoutRef = useRef(null); // Timer para navegação automática ao fim do vídeo
  const aulaConcluidaRef = useRef(false); // Ref para guardar status concluida sem problema de closure
  // Trava de segurança: nunca regride de true para false durante a vida da aula (reseta só ao trocar de aula)
  // Garante que race conditions entre pause-save e unmount-cleanup nunca sobrescrevam concluida=true com false
  const lastKnownConcluidaRef = useRef(false);
  // Fila de promessas para garantir que os saves (upserts) executem estritamente em ordem,
  // evitando que um save de 'pause' antigo sobrescreva um 'ended' mais novo devido a atraso de rede.
  const saveQueueRef = useRef(Promise.resolve());
  
  const [aulaPlaying, setAulaPlaying] = useState(null); // Dados da aula que está SENDO ASSISTIDA
  const videoKey = `${preparatorioId}_${disciplinaId}_${aulaId}`;
  
  const [videoId, setVideoId] = useState(null);
  const videoIdRef = useRef(videoId);
  useEffect(() => { videoIdRef.current = videoId; }, [videoId]);

  // Atualiza o videoId a partir dos dados da aula carregada
  useEffect(() => {
    if (aulaId && aulaId !== 'primeira_aula' && aulaPlaying && String(aulaPlaying.id) !== String(aulaId)) {
      return;
    }
    const id = aulaPlaying?.video_id || aulaPlaying?.videoId || videosPorAula[videoKey];
    const finalId = id || (aulaPlaying ? 'dQw4w9WgXcQ' : null);
    if (finalId) setVideoId(finalId);
  }, [aulaPlaying, videoKey, aulaId]);

  const velocidades = [0.5, 0.67, 0.75, 1, 1.25, 1.5, 1.75, 2];

  // Mantém os dados atualizados na ref para o momento em que o componente for desmontado ou a aula mudar
  useEffect(() => {
    // Propaga concluida=true para aulaConcluidaRef imediatamente (nunca regride para false)
    if (progressoAulas[aulaId]?.concluida || aulaConcluidaRef.current) {
      aulaConcluidaRef.current = true;
      lastKnownConcluidaRef.current = true; // Trava: nunca regride de true durante a vida da aula
    }
    unmountSaveRef.current = { 
      tempo: tempoAtual, 
      duracao: duracao, 
      aulaId: aulaId, 
      userId: user?.id,
      // Usa lastKnownConcluidaRef como backup definitivo — imune a race conditions de render
      concluida: lastKnownConcluidaRef.current || aulaConcluidaRef.current || progressoAulas[aulaId]?.concluida || false
    };
  }, [tempoAtual, duracao, aulaId, user, progressoAulas]);

  // Salva o progresso no banco de dados automaticamente caso o usuário saia da página ou troque de aula
  useEffect(() => {
    const currentAulaId = aulaId;
    return () => {
      const state = unmountSaveRef.current;
      // Lê lastKnownConcluidaRef e aulaConcluidaRef como fallbacks definitivos.
      // lastKnownConcluidaRef é a fonte mais confiável: nunca regride de true para false
      // durante a vida da aula, sendo imune a race conditions de render e cleanup.
      const foiConcluida = lastKnownConcluidaRef.current || state.concluida || aulaConcluidaRef.current;

      // Salva se: (1) é a aula correta, (2) tem userId, e
      // (3) há tempo assistido com duração conhecida, OU a aula já está marcada como concluída
      const devesSalvar = state.aulaId === currentAulaId
        && state.userId
        && (foiConcluida || (state.tempo > 0 && (state.duracao > 0 || duracaoRef.current > 0)));

      if (devesSalvar) {
        // Se a duração no unmount for inválida mas duracaoRef tem valor, usa duracaoRef.
        const dEfetiva = state.duracao > 0 ? state.duracao : (duracaoRef.current || 0);
        const isConcluida = foiConcluida || (dEfetiva > 0 && state.tempo >= dEfetiva * 0.9);
        const tempoFinal = isConcluida && dEfetiva > 0
          ? Math.max(state.tempo, dEfetiva)
          : Math.floor(state.tempo);

        // Usa a fila de saves para garantir que o unmount save ocorra APÓS
        // qualquer save pendente de pause ou ended.
        saveQueueRef.current = saveQueueRef.current.then(async () => {
          try {
            let response = await supabase.from('progresso').upsert({
              user_id: state.userId,
              aula_id: state.aulaId,
              tempo_assistido: Math.floor(tempoFinal),
              concluida: isConcluida,
              ultimo_acesso: new Date().toISOString()
            }, { onConflict: 'user_id,aula_id' });
            
            if (response.error && (String(response.error.message).toLowerCase().includes('jwt') || String(response.error.code) === '401')) {
              console.warn('[AulaPage] Token expirado ao sair. Atualizando sessão...');
              await supabase.auth.refreshSession();
              await supabase.from('progresso').upsert({
                user_id: state.userId,
                aula_id: state.aulaId,
                tempo_assistido: Math.floor(tempoFinal),
                concluida: isConcluida,
                ultimo_acesso: new Date().toISOString()
              }, { onConflict: 'user_id,aula_id' });
            }
            console.log('[AulaPage] Progresso salvo ao sair:', state.aulaId, isConcluida);
          } catch (err) {
            console.error('[AulaPage] Erro ao salvar progresso ao sair:', err);
          }
        });
      }
    };
  }, [aulaId]);

  // Verificar acesso do aluno baseado no plano e nível da aula
  // (a lógica detalhada de bloqueio por nível já é feita no isBloqueada abaixo)
  useEffect(() => {
    if (!authLoading) {
      setTemAcesso(true);
    }
  }, [authLoading]);

  const handleLogout = async () => {
    await contextHandleLogout();
    navigate('/');
  };

  // Buscar anotações da aula
  useEffect(() => {
    if (!user || !aulaId) return;

    const carregarAnotacao = async () => {
      const { data } = await supabase
        .from('anotacoes')
        .select('conteudo')
        .eq('user_id', user.id)
        .eq('aula_id', aulaId)
        .single();
      setAnotacao(data ? data.conteudo : '');
    };

    carregarAnotacao();
  }, [user, aulaId]);

  const salvarAnotacao = async (novoConteudo) => {
    if (!user || !aulaId) return;
    setSalvandoAnotacao(true);

    const { error } = await supabase
      .from('anotacoes')
      .upsert({
        user_id: user.id,
        aula_id: aulaId,
        conteudo: novoConteudo,
        updated_at: new Date()
      }, { onConflict: 'user_id,aula_id' });

    if (error) {
      console.error('Erro ao salvar anotação:', error);
    }
    setSalvandoAnotacao(false);
  };

  // Debounce para auto-salvamento
  useEffect(() => {
    if (anotacao === '') return;
    const delayDebounceFn = setTimeout(() => {
      salvarAnotacao(anotacao);
    }, 2000);
    return () => clearTimeout(delayDebounceFn);
  }, [anotacao]);

  // Buscar dados da disciplina, módulo e aulas
  useEffect(() => {
    const carregarDados = async () => {
      try {
        // Busca paralela ultra-rápida de todos os dados essenciais para o vídeo
        const [dRes, todasDiscRes, prepRes, modsRes, aulasRes] = await Promise.all([
          !disciplina
            ? supabase.from('disciplinas').select('*').eq('id', disciplinaId).single()
            : Promise.resolve({ data: disciplina }),
          supabase.from('disciplinas').select('*').eq('preparatorio_id', preparatorioId),
          supabase.from('preparatorios').select('nome, logo, gratuito').eq('id', preparatorioId).single(),
          supabase.from('modulos').select('*').eq('disciplina_id', browsingDisciplinaId),
          supabase.from('aulas').select('*').eq('modulo_id', browsingModuloId).order('ordem', { ascending: true })
        ]);

        if (dRes?.data) setDisciplina(dRes.data);

        const todasDisciplinas = todasDiscRes?.data || [];
        setListaDisciplinas(todasDisciplinas.sort((a, b) => (a.ordem || 999) - (b.ordem || 999) || String(a.id).localeCompare(String(b.id))));

        // Encontra disciplina e módulo explorados diretamente na memória sem requisições extras
        const discExplora = todasDisciplinas.find(d => d.id === browsingDisciplinaId) || null;
        setBrowsingDisciplina(discExplora);

        const todosModulos = (modsRes?.data || []).sort((a, b) => (a.ordem || 999) - (b.ordem || 999) || String(a.id).localeCompare(String(b.id)));
        setListaModulos(todosModulos);

        const modExplora = todosModulos.find(m => m.id === browsingModuloId) || null;
        setBrowsingModulo(modExplora);

        const prepObj = prepRes?.data;
        if (prepObj) {
          setPrepNome(prepObj.nome || '');
          setPrepLogo(prepObj.logo || '');
          setPrepGratuito(prepObj.gratuito ?? false);
        }

        const normalizar = (lista) => (lista || []).map(a => ({
          ...a,
          moduloId: a.moduloId || a.modulo_id,
          videoId: a.videoId || a.video_id,
          video_id: a.video_id || a.videoId,
          duracao: a.duracao || a.duracao_str || null,
          pdf_url: a.pdf_url || null
        }));

        const aulasFinais = normalizar(aulasRes?.data || []).sort((a, b) => (a.ordem || 999) - (b.ordem || 999) || String(a.id).localeCompare(String(b.id)));
        setListaAulas(aulasFinais);

        // Carregar Documentos em segundo plano para liberar o player de vídeo imediatamente
        if (prepObj?.nome) {
          supabase.from('documentos').select('*').order('created_at', { ascending: false }).then(({ data: allDocs }) => {
            if (allDocs) {
              const cleanDocs = allDocs.map(doc => {
                let fonte = 'Avulso';
                let tituloLimpo = doc.titulo;
                if (doc.titulo.startsWith('[') && doc.titulo.includes('] ')) {
                  const parts = doc.titulo.split('] ');
                  fonte = parts[0].replace('[', '').trim();
                  tituloLimpo = parts.slice(1).join('] ').trim();
                }
                return { ...doc, fonte, tituloLimpo };
              });
              const filteredDocs = cleanDocs.filter(d => d.fonte === prepObj.nome);
              setDocsDoPreparatorio(filteredDocs);
            }
          });
        }
      } catch (err) {
        console.error('Erro inesperado no carregarDados:', err);
      }
    };
    carregarDados();
  }, [disciplinaId, moduloId, browsingDisciplinaId, browsingModuloId, preparatorioId]);

  // Efeito separado APENAS para buscar a aula atual (evita delay enorme ao trocar de vídeo)
  useEffect(() => {
    const fetchPlaying = async () => {
      const normalizar = (lista) => (lista || []).map(a => ({
        ...a,
        moduloId: a.moduloId || a.modulo_id,
        videoId: a.videoId || a.video_id,
        video_id: a.video_id || a.videoId
      }));

      try {
        if (aulaId === 'primeira_aula') {
            const { data: realModAulas, error } = await supabase.from('aulas').select('*').eq('modulo_id', moduloId).order('ordem', { ascending: true }).limit(1);
            if (!error && realModAulas && realModAulas.length > 0) {
              const aulaReal = normalizar(realModAulas)[0];
              setAulaPlaying(aulaReal);
              navigate(`/aula/${carreiraId}/${preparatorioId}/${disciplinaId}/${moduloId}/${aulaReal.id}`, { replace: true });
            }
        } else {
            // OPTIMIZATION & BUGFIX: Primeiro procura na lista local. 
            // Isso evita travamentos (erros 406 de RLS) caso o token expire no momento exato em que a aula acaba.
            const aulaNaLista = listaAulas.find(a => String(a.id) === String(aulaId));
            if (aulaNaLista) {
              setAulaPlaying(aulaNaLista);
            } else {
              const { data: aulaSolo, error } = await supabase.from('aulas').select('*').eq('id', aulaId).single();
              if (!error && aulaSolo) setAulaPlaying(normalizar([aulaSolo])[0]);
            }
        }
      } catch (err) {
        console.error('[AulaPage] Erro no fetchPlaying:', err);
      }
    };
    if (aulaId && moduloId) {
      fetchPlaying();
    }
  }, [aulaId, moduloId, disciplinaId, preparatorioId, carreiraId, navigate, listaAulas]);

  // Sincronizar o estado de browsing quando a URL mudar de verdade (ex: usuário clicou em uma aula)
  useEffect(() => {
    setBrowsingDisciplinaId(disciplinaId);
    setBrowsingModuloId(moduloId);
  }, [disciplinaId, moduloId]);

  // Carregar progresso do Supabase
  useEffect(() => {
    if (!user || listaAulas.length === 0) return;
    
    const carregarProgressoModulo = async () => {
      try {
        const idsAulas = listaAulas.map(a => a.id);
        const { data, error } = await supabase
          .from('progresso')
          .select('aula_id, tempo_assistido, concluida')
          .eq('user_id', user.id)
          .in('aula_id', idsAulas);
        
        if (data && !error) {
          setProgressoAulas(prev => {
            const novoMap = { ...prev };
            data.forEach(p => {
              const atual = prev[p.aula_id];
              // Usa aulaConcluidaRef como fallback se esta é a aula atual
              // (protege contra race condition onde o banco ainda não reflete o save mais recente)
              const refConcluida = String(p.aula_id) === String(aulaId) && (aulaConcluidaRef.current || lastKnownConcluidaRef.current);
              novoMap[p.aula_id] = {
                ...p,
                // Preserva o concluida=true local, pois o banco pode estar desatualizado (race condition do upsert otimista)
                // BUGFIX: parênteses explícitos para garantir precedência correta do operador ternário
                concluida: (refConcluida || (atual && atual.concluida)) ? true : p.concluida,
                // Preserva o maior tempo assistido
                tempo_assistido: Math.max(atual?.tempo_assistido || 0, p.tempo_assistido || 0)
              };
            });
            return novoMap;
          });
          progressoAulasLoadedRef.current = true;
          
          // Se a aula atual tiver progresso salvo e ainda não foi resumida
          const progressoAtual = data.find(p => String(p.aula_id) === String(aulaId));
          if (!hasResumedRef.current && progressoAtual) {
            // Se a aula já está concluída, começa do início (evita disparar ENDED automaticamente
            // ao retomar no final do vídeo, o que causaria um loop infinito de navegação)
            if (progressoAtual.concluida) {
              hasResumedRef.current = true;
            } else {
              const seekTime = progressoAtual.tempo_assistido || 0;
              if (seekTime > 0) {
                // Limita o seek a no máximo 90% da duração conhecida para nunca aterrissar
                // exatamente no final do vídeo e disparar o evento ENDED prematuramente
                const duracaoConhecida = Number(aulaPlaying?.duracao) || 0;
                const seekTimeSafe = duracaoConhecida > 0
                  ? Math.min(seekTime, duracaoConhecida * 0.89)
                  : seekTime;
                setTempoAtual(seekTimeSafe);
                seekTimePendenteRef.current = seekTimeSafe; // Sempre guarda para o player aplicar quando ficar pronto
              } else {
                hasResumedRef.current = true;
              }
            }
          }
        }
      } catch (err) {
        console.error('Erro ao carregar progresso:', err);
      }
    };
    
    carregarProgressoModulo();
  // BUGFIX: playerReady removido das dependências para evitar que a query ao banco
  // seja repetida toda vez que o player fica pronto — o que sobrescrevia concluida=true
  // com o valor desatualizado do banco (race condition).
  // O seek quando o player fica pronto agora é tratado no efeito abaixo.
  }, [user, listaAulas, aulaId]);

  // Efeito separado: aplica o seek pendente quando o player ficar pronto,
  // sem disparar nova query ao banco de dados.
  useEffect(() => {
    if (!playerReady || !player || hasResumedRef.current) return;
    const pendente = seekTimePendenteRef.current;
    if (pendente > 0) {
      player.seekTo(pendente, true);
      seekTimePendenteRef.current = 0;
      hasResumedRef.current = true;
    }
  }, [playerReady, player]);

  // Carregar progresso geral de todas as disciplinas e módulos do preparatório
  useEffect(() => {
    if (!user || !preparatorioId || listaDisciplinas.length === 0) return;

    const carregarProgressoGeral = async () => {
      try {
        const idsDisciplinas = listaDisciplinas.map(d => d.id);
        
        // 1. Buscar todos os módulos das disciplinas deste curso
        const { data: todosModulos } = await supabase
          .from('modulos')
          .select('id, disciplina_id')
          .in('disciplina_id', idsDisciplinas);
        
        if (!todosModulos) return;
        const idsModulos = todosModulos.map(m => m.id);

        // 2. Buscar contagem de aulas por módulo
        const { data: contagemAulas } = await supabase
          .from('aulas')
          .select('id, modulo_id')
          .in('modulo_id', idsModulos);
        
        if (!contagemAulas) return;

        // 3. Buscar progresso do usuário para essas aulas
        const idsAulas = contagemAulas.map(a => a.id);
        const { data: progressoUser } = await supabase
          .from('progresso')
          .select('aula_id')
          .eq('user_id', user.id)
          .eq('concluida', true)
          .in('aula_id', idsAulas);
        
        const aulasConcluidasIds = new Set(progressoUser?.map(p => p.aula_id) || []);

        // Calcular progresso por módulo
        const modProgress = {};
        idsModulos.forEach(mId => {
          const aulasDoModulo = contagemAulas.filter(a => a.modulo_id === mId);
          const total = aulasDoModulo.length;
          const concluidas = aulasDoModulo.filter(a => aulasConcluidasIds.has(a.id)).length;
          modProgress[mId] = total > 0 ? Math.round((concluidas / total) * 100) : 0;
        });

        // Calcular progresso por disciplina
        const discProgress = {};
        idsDisciplinas.forEach(dId => {
          const modulosDaDisc = todosModulos.filter(m => m.disciplina_id === dId).map(m => m.id);
          const aulasDaDisc = contagemAulas.filter(a => modulosDaDisc.includes(a.modulo_id));
          const total = aulasDaDisc.length;
          const concluidas = aulasDaDisc.filter(a => aulasConcluidasIds.has(a.id)).length;
          discProgress[dId] = total > 0 ? Math.round((concluidas / total) * 100) : 0;
        });

        setProgressoGeral({ disciplinas: discProgress, modulos: modProgress });
      } catch (err) {
        console.error('Erro ao carregar progresso geral:', err);
      }
    };

    carregarProgressoGeral();
  }, [user, preparatorioId, listaDisciplinas]);

  // Salvar progresso no Supabase
  const salvarProgresso = useCallback(async (tempo, forceSave = false, marcarConcluida = false) => {
    if (!user || !temAcesso) return;
    if (!progressoAulasLoadedRef.current) return; // Aguarda carregar dados reais do DB antes de sobrescrever
    
    // Evita sobrescrever o histórico com 0:00 se a aula ainda está aguardando para pular pro minuto certo
    if (!hasResumedRef.current && tempo < 5 && !marcarConcluida) {
      return;
    }

    const durEfetiva = Math.max(
      duracaoRef.current || 0,
      duracao || 0,
      Number(aulaPlaying?.duracao) || 0
    );
    const tempoFinal = marcarConcluida && durEfetiva > 0
      ? Math.max(tempo, durEfetiva)
      : tempo;
    // Usa a ref para verificar conclusão — evita problema de closure stale com o estado React
    // aulaConcluidaRef nunca regride de true para false, garantindo que saves posteriores
    // (ex: ao pausar após ter concluído) não sobrescrevam concluida=true com false no banco.
    // IMPORTANTE: a conclusão é controlada APENAS pelo parâmetro marcarConcluida (passado após
    // 20s de reprodução pelo tracking, ou ao fim do vídeo). Nenhuma heurística de % aqui,
    // para evitar falso "concluída" em aulas abertas por longo tempo sem assistir.
    const jaEstavaConcluida = aulaConcluidaRef.current || lastKnownConcluidaRef.current || progressoAulas[aulaId]?.concluida || false;
    const isConcluida = jaEstavaConcluida || marcarConcluida;
    // Propaga imediatamente para as refs se concluída agora
    if (isConcluida) {
      aulaConcluidaRef.current = true;
      lastKnownConcluidaRef.current = true; // Trava definitiva — o save de pause não vai reverter isso
      // Sincroniza unmountSaveRef imediatamente para proteger contra cleanup rápido
      if (unmountSaveRef.current) unmountSaveRef.current.concluida = true;
    }

    // Atualiza o progresso em tempo real no estado local
    setProgressoAulas(prev => {
      const prevProg = prev[aulaId];
      if (
        prevProg
        && prevProg.tempo_assistido === Math.floor(tempoFinal)
        && prevProg.concluida === isConcluida
      ) {
        return prev;
      }
      return {
        ...prev,
        [aulaId]: {
          ...prev[aulaId],
          tempo_assistido: Math.floor(tempoFinal),
          concluida: isConcluida,
        },
      };
    });

    const now = Date.now();
    // Bypass do throttle de 10s quando a aula está sendo marcada como concluída pela primeira vez
    const recemConcluida = marcarConcluida && !aulaConcluidaRef.current && !lastKnownConcluidaRef.current && !progressoAulas[aulaId]?.concluida;
    
    if (!forceSave && now - lastSaveTimeRef.current < 10000 && !recemConcluida) {
      return;
    }
    lastSaveTimeRef.current = now;

    // Adiciona o save na fila de promises para evitar race conditions (ex: pause logo antes de ended)
    const currentSavePromise = saveQueueRef.current.then(async () => {
      try {
        let response = await supabase
          .from('progresso')
          .upsert({
            user_id: user.id,
            aula_id: aulaId,
            tempo_assistido: Math.floor(tempoFinal),
            concluida: isConcluida,
            ultimo_acesso: new Date().toISOString(),
          }, {
            onConflict: 'user_id,aula_id',
          });

        // Tenta atualizar a sessão se o token JWT tiver expirado
        if (response.error && (String(response.error.message).toLowerCase().includes('jwt') || String(response.error.code) === '401')) {
          console.warn('[AulaPage] Token expirado ao salvar progresso. Atualizando sessão e tentando novamente...');
          await supabase.auth.refreshSession();
          response = await supabase
            .from('progresso')
            .upsert({
              user_id: user.id,
              aula_id: aulaId,
              tempo_assistido: Math.floor(tempoFinal),
              concluida: isConcluida,
              ultimo_acesso: new Date().toISOString(),
            }, {
              onConflict: 'user_id,aula_id',
            });
        }

        if (response.error) {
          console.error('Erro ao salvar progresso no Supabase:', response.error);
        }
      } catch (e) {
        console.error('Erro ao tentar salvar progresso:', e);
      }
    });

    saveQueueRef.current = currentSavePromise;
    return currentSavePromise;
  }, [user, temAcesso, aulaId, duracao, aulaPlaying]);

  const marcarAulaComoAssistida = async (playerInstance) => {
    let dur = duracaoRef.current || duracao || Number(aulaPlaying?.duracao) || 0;
    let tempo = dur;

    if (playerInstance && typeof playerInstance.getCurrentTime === 'function') {
      try {
        const t = playerInstance.getCurrentTime();
        const d = typeof playerInstance.getDuration === 'function' ? playerInstance.getDuration() : 0;
        if (d > 0) dur = d;
        if (t > 0) tempo = t;
      } catch (e) {
        console.warn('[AulaPage] Não foi possível ler tempo do player:', e);
      }
    }

    if (dur > 0) {
      duracaoRef.current = dur;
      setDuracao(dur);
      setTempoAtual(Math.max(tempo, dur));
      
      // Sincroniza as refs de desmontagem imediatamente para evitar condição de corrida
      // onde o unmount roda antes do state atualizar e salva concluida=false por engano
      aulaConcluidaRef.current = true;
      lastKnownConcluidaRef.current = true; // CRÍTICO: trava definitiva antes de qualquer navegação
      if (unmountSaveRef.current) {
        unmountSaveRef.current.tempo = Math.max(tempo, dur);
        unmountSaveRef.current.duracao = dur;
        unmountSaveRef.current.concluida = true; // CRÍTICO: marca como concluída antes de qualquer navegação
      }
    }

    if (salvarProgressoRef.current) {
      // Save DIRETO (bypass da fila) para garantir que concluida=true chega ao banco
      // antes de qualquer navegação — imune à race condition da fila de saves
      try {
        const directSavePromise = async () => {
          let response = await supabase.from('progresso').upsert({
            user_id: user?.id || unmountSaveRef.current?.userId,
            aula_id: aulaId,
            tempo_assistido: Math.floor(Math.max(tempo, dur)),
            concluida: true,
            ultimo_acesso: new Date().toISOString()
          }, { onConflict: 'user_id,aula_id' });

          if (response.error && (String(response.error.message).toLowerCase().includes('jwt') || String(response.error.code) === '401')) {
            console.warn('[AulaPage] Token expirado no save direto. Atualizando...');
            await supabase.auth.refreshSession();
            await supabase.from('progresso').upsert({
              user_id: user?.id || unmountSaveRef.current?.userId,
              aula_id: aulaId,
              tempo_assistido: Math.floor(Math.max(tempo, dur)),
              concluida: true,
              ultimo_acesso: new Date().toISOString()
            }, { onConflict: 'user_id,aula_id' });
          }
        };

        await Promise.race([
          directSavePromise(),
          new Promise(resolve => setTimeout(resolve, 5000))
        ]);
      } catch (e) {
        console.error('[AulaPage] Erro no save direto de marcarAulaComoAssistida:', e);
      }
      // Também enfileira na fila normal como redundância
      salvarProgressoRef.current(Math.max(tempo, dur), true, true);
    }
  };

  const marcarAulaComoAssistidaRef = useRef(marcarAulaComoAssistida);
  useEffect(() => {
    marcarAulaComoAssistidaRef.current = marcarAulaComoAssistida;
  });

  const toggleMarcarConcluida = async () => {
    if (!user || !temAcesso || salvandoManual) return;
    setSalvandoManual(true);
    
    const statusAtual = aulaConcluidaRef.current || progressoAulas[aulaId]?.concluida || false;
    const novoStatus = !statusAtual;

    // Atualiza estado local e refs instantaneamente para a UI responder rápido
    aulaConcluidaRef.current = novoStatus;
    lastKnownConcluidaRef.current = novoStatus; // Segue o toggle (pode voltar a false se desmarcar)
    setProgressoAulas(prev => ({
      ...prev,
      [aulaId]: {
        ...(prev[aulaId] || {}),
        concluida: novoStatus,
      }
    }));

    try {
      let response = await supabase
        .from('progresso')
        .upsert({
          user_id: user.id,
          aula_id: aulaId,
          tempo_assistido: Math.floor(tempoAtual),
          concluida: novoStatus,
          ultimo_acesso: new Date().toISOString(),
        }, {
          onConflict: 'user_id,aula_id',
        });
        
      if (response.error && (String(response.error.message).toLowerCase().includes('jwt') || String(response.error.code) === '401')) {
        await supabase.auth.refreshSession();
        response = await supabase
          .from('progresso')
          .upsert({
            user_id: user.id,
            aula_id: aulaId,
            tempo_assistido: Math.floor(tempoAtual),
            concluida: novoStatus,
            ultimo_acesso: new Date().toISOString(),
          }, {
            onConflict: 'user_id,aula_id',
          });
      }

      if (response.error) {
        console.error('Erro ao alternar status de conclusão:', response.error);
        // Reverte em caso de erro fatal
        aulaConcluidaRef.current = statusAtual;
        lastKnownConcluidaRef.current = statusAtual;
        setProgressoAulas(prev => ({
          ...prev,
          [aulaId]: { ...(prev[aulaId] || {}), concluida: statusAtual }
        }));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSalvandoManual(false);
    }
  };

  const salvarPdfUrl = async (novaUrl) => {
    if (planoUsuario !== 'premium') return;
    
    // A coluna 'pdf_url' não existe na tabela 'aulas'. 
    // Por favor, adicione-a no Supabase Dashboard como text (nullable) para habilitar esta função.
    alert('Esta função exige a coluna "pdf_url" na tabela "aulas". Por favor, adicione-a no Supabase Dashboard.');
    
    /* 
    const { error } = await supabase.from('aulas').update({ pdf_url: novaUrl }).eq('id', aulaId);
    if (!error) {
      setAulaPlaying(prev => ({ ...prev, pdf_url: novaUrl }));
      setListaAulas(prev => prev.map(a => a.id === aulaId ? { ...a, pdf_url: novaUrl } : a));
      alert('PDF atualizado com sucesso!');
    } else {
      alert('Erro ao salvar PDF: ' + error.message);
    }
    */
  };

  const salvarProgressoRef = useRef(salvarProgresso);

  useEffect(() => {
    salvarProgressoRef.current = salvarProgresso;
    if (duracao > 0) duracaoRef.current = duracao;
  }, [salvarProgresso, duracao]);

  const stopProgressTracking = () => {
    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }
  };

  const startProgressTracking = (currentPlayer) => {
    stopProgressTracking();
    progressIntervalRef.current = setInterval(() => {
      if (currentPlayer && typeof currentPlayer.getCurrentTime === 'function') {
        try {
          const tempo = currentPlayer.getCurrentTime();
          setTempoAtual(tempo);
          const dur = duracaoRef.current || duracao;
          // Marca como assistida após 20 segundos (estilo GranCursos), independente da duração total
          if (tempo >= 20) {
            if (salvarProgressoRef.current) {
              salvarProgressoRef.current(tempo, false, true);
            }
          } else if (salvarProgressoRef.current) {
            salvarProgressoRef.current(tempo, false, false);
          }
        } catch (e) {
          console.error('Erro no tracking de progresso:', e);
          stopProgressTracking();
        }
      }
    }, 1000);
  };


  // ─── INICIALIZAÇÃO E GERENCIAMENTO DO PLAYER ───
  // Recria o player 100% do zero sempre que a aula ou o vídeo muda, evitando bugs da API do YouTube
  useEffect(() => {
    if (!videoId) return;

    // Evita race condition: se a rota mudou (aulaId atualizado), 
    // mas o aulaPlaying ainda é da aula anterior, aguarda o state atualizar.
    if (aulaId && aulaId !== 'primeira_aula' && aulaPlaying && String(aulaPlaying.id) !== String(aulaId)) {
      return;
    }

    setTempoAtual(0);
    setDuracao(0);
    duracaoRef.current = 0;
    hasResumedRef.current = false;
    hasEndedRef.current = false;
    aulaConcluidaRef.current = false; // Reseta o flag de conclusão ao trocar de aula
    lastKnownConcluidaRef.current = false; // Reseta a trava de segurança ao trocar de aula
    if (videoEndTimeoutRef.current) { clearTimeout(videoEndTimeoutRef.current); videoEndTimeoutRef.current = null; }
    seekTimePendenteRef.current = 0;
    stopProgressTracking();

    // OPTIMIZATION: Reaproveita o iframe existente no Desktop para transição instantânea!
    // Evita a temida "tela preta de 8 segundos" causada pela recriação do iframe.
    if (!isIOS && playerInstanceRef.current && typeof playerInstanceRef.current.loadVideoById === 'function') {
      try {
        console.log("[AulaPage] Reaproveitando iframe para transição rápida do vídeo:", videoId);
        playerInstanceRef.current.loadVideoById({ videoId, startSeconds: 0 });
        return; // Retorna cedo para não destruir o player!
      } catch (e) {
        console.warn("[AulaPage] Erro ao tentar reaproveitar player, recriando do zero...", e);
      }
    }

    if (playerInstanceRef.current) {
      try { playerInstanceRef.current.destroy(); } catch (e) {}
      playerInstanceRef.current = null;
      setPlayerReady(false);
    }

    if (!window.YT) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
    }

    const container = isIOS ? null : playerContainerRef.current;
    if (!isIOS && container) {
      // Esvazia manualmente o container DOM
      container.innerHTML = '';
      // Cria a div filha onde a API do YouTube vai injetar o iframe
      const div = document.createElement('div');
      div.style.width = '100%';
      div.style.height = '100%';
      container.appendChild(div);
      playerRef.current = div;
    }

    const criarPlayer = () => {
      const targetEl = isIOS ? iosIframeRef.current : playerRef.current;
      if (!targetEl) return;

      const config = {
        events: {
          onReady: (event) => {
            setPlayerReady(true);

            // Desliga legendas via API do YouTube (mais confiável que só parâmetros URL)
            try {
              event.target.unloadModule('cc');
              event.target.unloadModule('captions');
            } catch (e) {}

            const videoDur = event.target.getDuration();
            setDuracao(videoDur);
            if (videoDur > 0) duracaoRef.current = videoDur;

            if (aulaId && (!aulaPlaying?.duracao)) {
              supabase
                .from('aulas')
                .update({ duracao: videoDur })
                .eq('id', aulaId)
                .then(({ error }) => {
                  if (!error) {
                    setListaAulas(prev => prev.map(a => a.id === aulaId ? { ...a, duracao: videoDur } : a));
                  }
                });
            }

            if (seekTimePendenteRef.current > 0) {
              // Garante que nunca fazemos seek para além de 89% da duração real do vídeo,
              // evitando que o evento ENDED seja disparado logo ao carregar (loop infinito)
              const seekSafe = videoDur > 0
                ? Math.min(seekTimePendenteRef.current, videoDur * 0.89)
                : seekTimePendenteRef.current;
              event.target.seekTo(seekSafe, true);
              setTempoAtual(seekSafe);
              hasResumedRef.current = true;
              seekTimePendenteRef.current = 0;
            }
          },
          onStateChange: (event) => {
            if (event.data === window.YT.PlayerState.PLAYING) {
              // Garante que o sistema sabe que o vídeo já rodou (libera fallbacks)
              hasResumedRef.current = true;
              
              // Reforço: desliga as legendas também quando o vídeo começa a tocar (carregamento tardio do módulo)
              try {
                event.target.unloadModule('cc');
                event.target.unloadModule('captions');
              } catch (e) {}
              // Se o player der reload na stream (ex: após pausa longa com token expirado),
              // ele recomeça do 0 sem disparar ENDED. Detectamos isso e forçamos o seek.
              const currentT = event.target.getCurrentTime();
              if (currentT < 2 && tempoAtualRef.current > 10) {
                console.warn("[AulaPage] YouTube reloaded stream unexpectedly. Seeking back to", tempoAtualRef.current);
                event.target.seekTo(tempoAtualRef.current, true);
              }
              
              setIsPlaying(true);
              if (document.activeElement?.tagName === 'IFRAME') {
                window.focus();
              }
              // Cancela timer de navegação automática se o usuário retomou a reprodução
              if (videoEndTimeoutRef.current) { clearTimeout(videoEndTimeoutRef.current); videoEndTimeoutRef.current = null; }
              const currentDur = event.target.getDuration();
              if (currentDur > 0 && duracaoRef.current === 0) {
                setDuracao(currentDur);
                duracaoRef.current = currentDur;
              }
              if (velocidadeRef.current !== 1 && typeof event.target.setPlaybackRate === 'function') {
                try { event.target.setPlaybackRate(velocidadeRef.current); } catch (_) {}
              }
              startProgressTracking(event.target);
            } else {
              stopProgressTracking();
              if (event.data === window.YT.PlayerState.PAUSED || event.data === -1 || event.data === window.YT.PlayerState.BUFFERING) {
                if (event.data === window.YT.PlayerState.PAUSED) {
                  setIsPlaying(false);
                  if (document.activeElement?.tagName === 'IFRAME') {
                    window.focus();
                  }
                  const pTime = typeof event.target.getCurrentTime === 'function' ? event.target.getCurrentTime() : 0;
                  if (pTime > 0 && salvarProgressoRef.current) {
                    // Se o vídeo pausou muito perto do fim (<=2s), marca como concluída
                    // para evitar race condition com o ENDED que vem logo em seguida
                    const durCheck = duracaoRef.current || 0;
                    const pertoDoFim = durCheck > 0 && (durCheck - pTime) <= 2;
                    salvarProgressoRef.current(pTime, true, pertoDoFim);
                  }
                }
                const pausedTime = typeof event.target.getCurrentTime === 'function' ? event.target.getCurrentTime() : 0;
                
                // FALLBACK CRÍTICO: às vezes o YouTube não dispara ENDED, e entra em PAUSED,
                // UNSTARTED (-1) ou BUFFERING (3) no final do vídeo. Detectamos isso e navegamos.
                const durFallback = duracaoRef.current || 0;
                // BUGFIX: Ao invés de usar porcentagem (98% = 54 seg. adiantado num video de 45m), 
                // usa um limite fixo absoluto de 2 segundos até o fim.
                if (durFallback > 0 && (durFallback - pausedTime) <= 2 && !hasEndedRef.current && hasResumedRef.current) {
                  console.log('[AulaPage] Vídeo parou no fim (<=2s). Agendando navegação automática...');
                  if (videoEndTimeoutRef.current) clearTimeout(videoEndTimeoutRef.current);
                  videoEndTimeoutRef.current = setTimeout(async () => {
                    if (!hasEndedRef.current) {
                      hasEndedRef.current = true;
                      try {
                        if (marcarAulaComoAssistidaRef.current) {
                          await marcarAulaComoAssistidaRef.current(playerInstanceRef.current);
                        }
                      } catch (e) {}
                      if (irParaProximaAulaRef.current) irParaProximaAulaRef.current();
                    }
                  }, 500);
                }
              }
              if (event.data === window.YT.PlayerState.ENDED) {
                setIsPlaying(false);
                stopProgressTracking();
                // Cancela qualquer timer de fallback pois o ENDED disparou normalmente
                if (videoEndTimeoutRef.current) { clearTimeout(videoEndTimeoutRef.current); videoEndTimeoutRef.current = null; }
                if (hasEndedRef.current) return; // Já navegou via fallback, ignora
                hasEndedRef.current = true;

                // Usa IIFE async para aguardar o save antes de navegar, sem tornar o callback inteiro async
                (async () => {
                  try {
                    if (marcarAulaComoAssistidaRef.current) {
                      await marcarAulaComoAssistidaRef.current(event.target);
                    }
                  } catch (e) {}
                  if (irParaProximaAulaRef.current) irParaProximaAulaRef.current();
                })();
              }
            }
          },
          onError: (event) => {
            console.error('[AulaPage] YouTube player error. Code:', event.data);
            // Code 5 = HTML5 player error (stream expirado após pausa longa)
            if (event.data === 5) {
              const currentVid = videoIdRef.current;
              if (currentVid) {
                console.log('[AulaPage] Recriando player após erro HTML5...');
                setVideoId(null);
                setTimeout(() => setVideoId(currentVid), 500);
              }
            }
          }
        }
      };

      if (!isIOS) {
        config.videoId = videoId;
        config.host = 'https://www.youtube-nocookie.com';
        config.playerVars = {
          controls: 0,
          modestbranding: 1,
          rel: 0,
          showinfo: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          cc_load_policy: 0,  // 0 = desabilita legendas automáticas
          cc_lang_pref: 'none', // evita legenda automática por idioma do sistema
          hl: 'pt',
          autoplay: 1, // Ativa o autoplay quando recriamos o player ao mudar de aula
          playsinline: 1,
          origin: window.location.origin
        };
      }

      const newPlayer = new window.YT.Player(targetEl, config);
      setPlayer(newPlayer);
      playerInstanceRef.current = newPlayer;
    };

    const tryInit = () => setTimeout(() => criarPlayer(), 50);

    if (window.YT && window.YT.Player) {
      tryInit();
    } else {
      window.onYouTubeIframeAPIReady = tryInit;
    }

    return () => {
      stopProgressTracking();
      if (videoEndTimeoutRef.current) { clearTimeout(videoEndTimeoutRef.current); videoEndTimeoutRef.current = null; }
      if (playerInstanceRef.current) {
        try { playerInstanceRef.current.destroy(); } catch (e) {}
        playerInstanceRef.current = null;
      }
      setPlayer(null);
      setPlayerReady(false);
      if (!isIOS && container) container.innerHTML = '';
    };
  }, [videoId, videoKey, isIOS]); // eslint-disable-line react-hooks/exhaustive-deps

  // Efeito para esconder os controles do iOS automaticamente quando está tocando
  useEffect(() => {
    if (isIOS) {
      if (isPlaying) {
        if (iosControlsTimeoutRef.current) clearTimeout(iosControlsTimeoutRef.current);
        iosControlsTimeoutRef.current = setTimeout(() => setShowIosControls(false), 3000);
      } else {
        setShowIosControls(true);
        if (iosControlsTimeoutRef.current) clearTimeout(iosControlsTimeoutRef.current);
      }
    }
    return () => { if (iosControlsTimeoutRef.current) clearTimeout(iosControlsTimeoutRef.current); }
  }, [isPlaying, isIOS]);

  // iOS: iframe nativo envia fim do vídeo via postMessage (sem evento ENDED da API)
  useEffect(() => {
    if (!isIOS || !videoId || !user) return;

    const onYoutubeMessage = (event) => {
      if (
        event.origin !== 'https://www.youtube-nocookie.com'
        && event.origin !== 'https://www.youtube.com'
      ) {
        return;
      }

      let payload = event.data;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }

      if (payload?.event === 'onStateChange' && payload.info === 0) { // 0 = ENDED
        if (hasEndedRef.current) return;
        hasEndedRef.current = true;
        
        // Usa IIFE async para aguardar o save antes de navegar
        (async () => {
          try {
            if (marcarAulaComoAssistidaRef.current) {
              await marcarAulaComoAssistidaRef.current(playerInstanceRef.current);
            }
          } catch (e) {}
          if (irParaProximaAulaRef.current) irParaProximaAulaRef.current();
        })();
      }
    };

    window.addEventListener('message', onYoutubeMessage);
    return () => window.removeEventListener('message', onYoutubeMessage);
  }, [isIOS, videoId, user, aulaId]);

  const handleShowIosControls = () => {
    setShowIosControls(true);
    if (iosControlsTimeoutRef.current) clearTimeout(iosControlsTimeoutRef.current);
    if (isPlaying) {
      iosControlsTimeoutRef.current = setTimeout(() => setShowIosControls(false), 3000);
    }
  };
  
  // Aplicar volume quando o player estiver pronto
  useEffect(() => {
    if (player && playerReady && typeof player.setVolume === 'function') {
      try {
        player.setVolume(volume);
      } catch (e) {
        console.error('Erro ao definir volume:', e);
      }
    }
  }, [volume, player, playerReady]);

  const mostrarShortcutOsd = (texto) => {
    setShortcutOsd(texto);
    if (shortcutOsdTimerRef.current) clearTimeout(shortcutOsdTimerRef.current);
    shortcutOsdTimerRef.current = setTimeout(() => {
      setShortcutOsd(null);
    }, 900);
  };

  const getSafeDuration = () => {
    const playerDur = player && typeof player.getDuration === 'function' ? player.getDuration() : 0;
    return duracaoRef.current || duracao || playerDur || 0;
  };

  // Botão Play/Pause unificado
  const togglePlayPause = (fromKeyboard = false) => {
    if (!player || typeof player.pauseVideo !== 'function') return;
    if (isPlaying) {
      player.pauseVideo();
      if (fromKeyboard === true) mostrarShortcutOsd('⏸ Pausado');
    } else {
      player.playVideo();
      if (fromKeyboard === true) mostrarShortcutOsd('▶ Reproduzindo');
    }
  };

  const seekBySeconds = (deltaSeconds, showOsd = false) => {
    if (!player || typeof player.getCurrentTime !== 'function' || typeof player.seekTo !== 'function') return;
    const dur = getSafeDuration();
    const atual = player.getCurrentTime() || 0;
    const novoTempo = dur > 0
      ? Math.max(0, Math.min(dur, atual + deltaSeconds))
      : Math.max(0, atual + deltaSeconds);
    player.seekTo(novoTempo, true);
    setTempoAtual(novoTempo);
    salvarProgresso(novoTempo, true);
    if (showOsd === true) {
      mostrarShortcutOsd(deltaSeconds < 0 ? `⏪ ${deltaSeconds}s` : `⏩ +${deltaSeconds}s`);
    }
  };

  const seekToTime = (targetTime, osdLabel) => {
    if (!player || typeof player.seekTo !== 'function') return;
    const dur = getSafeDuration();
    const clamped = dur > 0 ? Math.max(0, Math.min(dur, targetTime)) : Math.max(0, targetTime);
    player.seekTo(clamped, true);
    setTempoAtual(clamped);
    salvarProgresso(clamped, true);
    if (osdLabel) mostrarShortcutOsd(osdLabel);
  };

  const handleBackward = () => {
    seekBySeconds(-10, true);
  };

  const handleForward = () => {
    seekBySeconds(10, true);
  };

  const handleSeekStart = () => {
    setIsSeeking(true);
    stopProgressTracking();
  };

  const handleSeekChange = (e) => {
    const novoTempo = parseFloat(e.target.value);
    setTempoAtual(novoTempo);
  };

  const handleSeekEnd = (e) => {
    if (e?.currentTarget?.blur) {
      e.currentTarget.blur();
    }
    if (player && typeof player.seekTo === 'function') {
      player.seekTo(tempoAtual, true);
      salvarProgresso(tempoAtual, true);
      if (isPlaying) {
        startProgressTracking(player);
      }
    }
    setIsSeeking(false);
  };

  const handleProgressMouseMove = (e) => {
    if (!duracao || duracao <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const clientX = e.clientX !== undefined ? e.clientX : (e.touches && e.touches[0] ? e.touches[0].clientX : undefined);
    if (clientX === undefined) return;
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    const percent = (x / rect.width) * 100;
    const time = (x / rect.width) * duracao;
    setHoverProgressPos(percent);
    setHoverProgressTime(time);
    setIsHoveringProgress(true);
  };

  const handleProgressMouseLeave = () => {
    setIsHoveringProgress(false);
    setHoverProgressTime(null);
  };

  const handleVolumeChange = (e) => {
    const newVolume = parseInt(e.target.value, 10);
    if (newVolume > 0) {
      lastVolumeRef.current = newVolume;
      if (player && typeof player.unMute === 'function') {
        try { player.unMute(); } catch (_) {}
      }
    } else if (player && typeof player.mute === 'function') {
      try { player.mute(); } catch (_) {}
    }
    setVolume(newVolume);
    setMuted(newVolume === 0);
  };

  const handleMute = (showOsd = false) => {
    if (muted || volume === 0) {
      const restoreVol = lastVolumeRef.current > 0 ? lastVolumeRef.current : 100;
      if (player && typeof player.unMute === 'function') {
        try { player.unMute(); } catch (_) {}
      }
      if (player && typeof player.setVolume === 'function') {
        try { player.setVolume(restoreVol); } catch (_) {}
      }
      setVolume(restoreVol);
      setMuted(false);
      if (showOsd === true) mostrarShortcutOsd(`🔊 ${restoreVol}%`);
    } else {
      lastVolumeRef.current = volume;
      if (player && typeof player.mute === 'function') {
        try { player.mute(); } catch (_) {}
      }
      if (player && typeof player.setVolume === 'function') {
        try { player.setVolume(0); } catch (_) {}
      }
      setVolume(0);
      setMuted(true);
      if (showOsd === true) mostrarShortcutOsd('🔇 Mudo');
    }
  };

  const mudarVelocidade = (novaVelocidade) => {
    velocidadeRef.current = novaVelocidade; // mantém o ref atualizado para callbacks do player
    setVelocidade(novaVelocidade);
    if (player && typeof player.setPlaybackRate === 'function') {
      player.setPlaybackRate(novaVelocidade);
    }
  };

  // Filtra apenas aulas do módulo atual para calcular navegação correta
  // (listaAulas pode conter aulas de outro módulo quando o usuário navega pela barra lateral)
  const aulasDoModuloAtual = listaAulas.filter(a => String(a.modulo_id || a.moduloId) === String(moduloId));
  const currentIndex = aulasDoModuloAtual.findIndex(a => String(a.id) === String(aulaId));
  const currentModuloIndex = listaModulos.findIndex(m => String(m.id) === String(moduloId));
  
  // Se currentIndex === -1 significa que a lista local ainda não carregou as aulas do módulo correto.
  // Nesse caso habilitamos os botões (a função async irá buscar do banco e navegar corretamente).
  const listaLocalValida = currentIndex !== -1;
  const temProximaNaMesmaLista = listaLocalValida && currentIndex < aulasDoModuloAtual.length - 1;
  const temProximoModulo = currentModuloIndex !== -1 && currentModuloIndex < listaModulos.length - 1;
  const temProxima = temProximaNaMesmaLista || temProximoModulo || !listaLocalValida;
  
  const temAnteriorNaMesmaLista = listaLocalValida && currentIndex > 0;
  const temModuloAnterior = currentModuloIndex > 0;
  const temAnterior = temAnteriorNaMesmaLista || temModuloAnterior || (!listaLocalValida && currentModuloIndex > 0);

  const irParaProximaAula = useCallback(async () => {
    // Primeiro tenta usar a lista local (caso o browsing seja do módulo correto)
    let aulasDoModulo = listaAulas.filter(a => String(a.modulo_id || a.moduloId) === String(moduloId));

    // Se a lista local não pertence ao módulo atual (usuário estava navegando em outro módulo),
    // busca diretamente do banco para garantir dados corretos
    if (aulasDoModulo.length === 0 || !aulasDoModulo.find(a => String(a.id) === String(aulaId))) {
      try {
        const dbQuery = supabase
          .from('aulas')
          .select('*')
          .eq('modulo_id', moduloId)
          .order('ordem', { ascending: true });
        const dbTimeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000));
        const { data: aulasDB } = await Promise.race([dbQuery, dbTimeout]);
        if (aulasDB && aulasDB.length > 0) {
          aulasDoModulo = aulasDB.map(a => ({ ...a, moduloId: a.modulo_id, videoId: a.video_id }));
        }
      } catch (e) {
        console.warn('[irParaProximaAula] DB falhou/timeout, usando dados locais:', e.message);
      }
    }

    const idx = aulasDoModulo.findIndex(a => String(a.id) === String(aulaId));
    const modIdx = listaModulos.findIndex(m => String(m.id) === String(moduloId));
    const temProxNaLista = idx !== -1 && idx < aulasDoModulo.length - 1;
    const temProxMod = modIdx !== -1 && modIdx < listaModulos.length - 1;

    if (temProxNaLista) {
      const proxima = aulasDoModulo[idx + 1];
      navigate(`/aula/${carreiraId}/${preparatorioId}/${disciplinaId}/${moduloId}/${proxima.id}`);
    } else if (temProxMod) {
      const proximoMod = listaModulos[modIdx + 1];
      navigate(`/aula/${carreiraId}/${preparatorioId}/${disciplinaId}/${proximoMod.id}/primeira_aula`);
    }
  }, [listaAulas, listaModulos, aulaId, moduloId, carreiraId, preparatorioId, disciplinaId, navigate]);

  const irParaAulaAnterior = useCallback(async () => {
    // Primeiro tenta usar a lista local (caso o browsing seja do módulo correto)
    let aulasDoModulo = listaAulas.filter(a => String(a.modulo_id || a.moduloId) === String(moduloId));

    // Se a lista local não pertence ao módulo atual, busca do banco
    if (aulasDoModulo.length === 0 || !aulasDoModulo.find(a => String(a.id) === String(aulaId))) {
      try {
        const dbQuery = supabase
          .from('aulas')
          .select('*')
          .eq('modulo_id', moduloId)
          .order('ordem', { ascending: true });
        const dbTimeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000));
        const { data: aulasDB } = await Promise.race([dbQuery, dbTimeout]);
        if (aulasDB && aulasDB.length > 0) {
          aulasDoModulo = aulasDB.map(a => ({ ...a, moduloId: a.modulo_id, videoId: a.video_id }));
        }
      } catch (e) {
        console.warn('[irParaAulaAnterior] DB falhou/timeout, usando dados locais:', e.message);
      }
    }

    const idx = aulasDoModulo.findIndex(a => String(a.id) === String(aulaId));
    const modIdx = listaModulos.findIndex(m => String(m.id) === String(moduloId));
    const temAntNaLista = idx > 0;
    const temAntMod = modIdx > 0;

    if (temAntNaLista) {
      const anterior = aulasDoModulo[idx - 1];
      navigate(`/aula/${carreiraId}/${preparatorioId}/${disciplinaId}/${moduloId}/${anterior.id}`);
    } else if (temAntMod) {
      const modAnterior = listaModulos[modIdx - 1];
      navigate(`/aula/${carreiraId}/${preparatorioId}/${disciplinaId}/${modAnterior.id}/primeira_aula`);
    }
  }, [listaAulas, listaModulos, aulaId, moduloId, carreiraId, preparatorioId, disciplinaId, navigate]);

  const irParaProximaAulaRef = useRef(irParaProximaAula);
  const irParaAulaAnteriorRef = useRef(irParaAulaAnterior);

  // Sempre mantém os refs atualizados com a versão mais recente das funções
  // (importante para o callback do player YouTube que captura o ref em closure)
  useEffect(() => {
    irParaProximaAulaRef.current = irParaProximaAula;
    irParaAulaAnteriorRef.current = irParaAulaAnterior;
  });

  useEffect(() => {
    const handleKeyDown = (e) => {
      // Não intercepta atalhos do navegador/SO (Ctrl+F, Ctrl+C, Alt+Seta, Cmd+R, etc.)
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const activeEl = document.activeElement;
      const isRangeOrNonTextInput =
        activeEl?.tagName === 'INPUT' &&
        ['range', 'button', 'checkbox', 'radio', 'submit', 'reset'].includes(
          (activeEl.type || 'text').toLowerCase()
        );
      if (
        activeEl &&
        ((activeEl.tagName === 'INPUT' && !isRangeOrNonTextInput) ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable)
      ) {
        return;
      }

      const a = keydownActionsRef.current;
      const key = e.code === 'Space' ? ' ' : e.key;
      const lowerKey = (key || '').toLowerCase();

      // Shift + N (próxima aula) / Shift + P (aula anterior)
      if (e.shiftKey && lowerKey === 'n') {
        e.preventDefault();
        e.stopPropagation();
        irParaProximaAulaRef.current?.();
        return;
      }
      if (e.shiftKey && lowerKey === 'p') {
        e.preventDefault();
        e.stopPropagation();
        irParaAulaAnteriorRef.current?.();
        return;
      }

      // Velocidade: < diminuir / > aumentar
      if (key === '<' || key === '>') {
        e.preventDefault();
        e.stopPropagation();
        const idx = a.velocidades.indexOf(a.velocidade);
        const curIdx = idx === -1 ? a.velocidades.indexOf(1) : idx;
        const nextIdx =
          key === '<'
            ? Math.max(0, curIdx - 1)
            : Math.min(a.velocidades.length - 1, curIdx + 1);
        const novaVel = a.velocidades[nextIdx];
        a.mudarVelocidade(novaVel);
        a.mostrarShortcutOsd(`⚡ ${novaVel}x`);
        return;
      }

      // Teclas 0 a 9: ir para 0%..90% do vídeo
      if (!e.shiftKey && key >= '0' && key <= '9') {
        e.preventDefault();
        e.stopPropagation();
        const pct = parseInt(key, 10) * 10;
        const dur = a.getSafeDuration();
        if (dur > 0) {
          a.seekToTime((pct / 100) * dur, `🎯 ${pct}%`);
        }
        return;
      }

      // Atalhos idênticos ao YouTube
      switch (lowerKey) {
        case 'arrowleft': // ← volta 5 segundos
          e.preventDefault();
          e.stopPropagation();
          a.seekBySeconds(-5, true);
          break;
        case 'arrowright': // → avança 5 segundos
          e.preventDefault();
          e.stopPropagation();
          a.seekBySeconds(5, true);
          break;
        case 'j': // J → volta 10 segundos
          e.preventDefault();
          e.stopPropagation();
          a.handleBackward();
          break;
        case 'l': // L → avança 10 segundos
          e.preventDefault();
          e.stopPropagation();
          a.handleForward();
          break;
        case 'k': // K → play/pause
        case ' ': // Espaço → play/pause
          e.preventDefault();
          e.stopPropagation();
          a.togglePlayPause(true);
          break;
        case 'm': // M → mudo
          e.preventDefault();
          e.stopPropagation();
          a.handleMute(true);
          break;
        case 'arrowup': { // ↑ volume +10%
          e.preventDefault();
          e.stopPropagation();
          const currentVol =
            a.player && typeof a.player.getVolume === 'function'
              ? a.player.getVolume()
              : a.volume;
          const vol = Math.min(100, Math.round((currentVol || 0) + 10));
          if (a.player && typeof a.player.unMute === 'function') {
            try { a.player.unMute(); } catch (_) {}
          }
          if (a.player && typeof a.player.setVolume === 'function') {
            try { a.player.setVolume(vol); } catch (_) {}
          }
          if (vol > 0) lastVolumeRef.current = vol;
          a.setVolume(vol);
          if (vol > 0) a.setMuted(false);
          a.mostrarShortcutOsd(`🔊 ${vol}%`);
          break;
        }
        case 'arrowdown': { // ↓ volume -10%
          e.preventDefault();
          e.stopPropagation();
          const currentVol =
            a.player && typeof a.player.getVolume === 'function'
              ? a.player.getVolume()
              : a.volume;
          const vol = Math.max(0, Math.round((currentVol || 0) - 10));
          if (vol === 0 && a.player && typeof a.player.mute === 'function') {
            try { a.player.mute(); } catch (_) {}
          }
          if (a.player && typeof a.player.setVolume === 'function') {
            try { a.player.setVolume(vol); } catch (_) {}
          }
          a.setVolume(vol);
          a.setMuted(vol === 0);
          a.mostrarShortcutOsd(vol === 0 ? '🔇 Mudo' : `🔊 ${vol}%`);
          break;
        }
        case 'home':
          e.preventDefault();
          e.stopPropagation();
          a.seekToTime(0, '⏮ Início');
          break;
        case 'end': {
          e.preventDefault();
          e.stopPropagation();
          const dur = a.getSafeDuration();
          if (dur > 0) {
            a.seekToTime(Math.max(0, dur - 2), '⏭ Fim');
          }
          break;
        }
        case 'f': // F → tela cheia / sair tela cheia
          e.preventDefault();
          e.stopPropagation();
          if (a.isFullscreen || a.iosFullscreen) {
            if (a.isFullscreen) a.sairTelaCheia();
            if (a.iosFullscreen) a.setIosFullscreen(false);
            a.mostrarShortcutOsd('🗗 Sair da tela cheia');
          } else {
            a.entrarTelaCheia();
            a.mostrarShortcutOsd('⛶ Tela cheia');
          }
          break;
        case 'escape':
          if (a.isFullscreen) a.sairTelaCheia();
          if (a.iosFullscreen) a.setIosFullscreen(false);
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      if (shortcutOsdTimerRef.current) clearTimeout(shortcutOsdTimerRef.current);
    };
  }, []);

  const entrarTelaCheia = () => {
    const elem = containerRef.current;
    if (elem?.requestFullscreen) elem.requestFullscreen();
    else if (elem?.webkitRequestFullscreen) elem.webkitRequestFullscreen();
    setIsFullscreen(true);
    setShowControls(true);
  };

  const sairTelaCheia = () => {
    if (document.exitFullscreen) document.exitFullscreen();
    else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    setIsFullscreen(false);
    setShowControls(true);
  };

  keydownActionsRef.current = {
    player,
    isPlaying,
    volume,
    velocidade,
    velocidades,
    isFullscreen,
    iosFullscreen,
    togglePlayPause,
    seekBySeconds,
    seekToTime,
    handleBackward,
    handleForward,
    handleMute,
    mudarVelocidade,
    getSafeDuration,
    mostrarShortcutOsd,
    setVolume,
    setMuted,
    entrarTelaCheia,
    sairTelaCheia,
    setIosFullscreen,
  };

  const handleMouseMove = () => {
    if (isFullscreen) {
      setShowControls(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setShowControls(false);
      }, 3000);
    }
  };

  useEffect(() => {
    if (isFullscreen) {
      timerRef.current = setTimeout(() => setShowControls(false), 3000);
    } else {
      if (timerRef.current) clearTimeout(timerRef.current);
      setShowControls(true);
    }
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [isFullscreen]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const isFull = !!document.fullscreenElement || !!document.webkitFullscreenElement;
      setIsFullscreen(isFull);
      if (!isFull) setShowControls(true);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  const formatarTempo = (segundos) => {
    if (!segundos || isNaN(segundos)) return '0:00';
    const horas = Math.floor(segundos / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const segs = Math.floor(segundos % 60);
    if (horas > 0) return `${horas}:${minutos.toString().padStart(2, '0')}:${segs.toString().padStart(2, '0')}`;
    return `${minutos}:${segs.toString().padStart(2, '0')}`;
  };

  const progressoPercentual = duracao > 0 ? (tempoAtual / duracao) * 100 : 0;

  // Tela de carregamento
  if (authLoading) {
    return <LoadingScreen text="Verificando seu acesso..." />;
  }


  // Verificação de bloqueio baseada no nível da aula e acesso ao curso específico
  const nivelAula = aulaPlaying?.nivel || 'basico'; // Pega o nível da aula (basico, medio, premium)
  const temCursoLiberado = 
    Array.isArray(preparatoriosLiberados) && (
      preparatoriosLiberados.includes(`${carreiraId}:${preparatorioId}`) ||
      preparatoriosLiberados.includes(`*:${preparatorioId}`)
    );

  const isBloqueada = 
    !prepGratuito && (
      (nivelAula === 'premium' && planoUsuario !== 'premium') ||
      (planoUsuario !== 'premium' && !temCursoLiberado)
    );

  if (isBloqueada && !isAdmin) {
    return (
      <div style={{...styles.appContainer, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#050505'}}>
        <div style={{
          backgroundColor: '#1A1A1A', borderRadius: '20px', padding: '48px',
          textAlign: 'center', border: '1px solid #333',
          boxShadow: '0 24px 80px rgba(0,0,0,0.9)', maxWidth: '420px'
        }}>
          <div style={{ marginBottom: '20px', display: 'flex', justifyContent: 'center' }}>
            <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#E50914" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 12px rgba(229,9,20,0.5))' }}><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
          </div>
          <h2 style={{color: '#FFF', margin: '0 0 10px', fontSize: '22px'}}>Conteúdo Bloqueado</h2>
          <p style={{color: '#AAA', fontSize: '14px', margin: '0 0 24px', lineHeight: '1.6'}}>
            Esta aula requer o plano <strong style={{color: '#FF9800'}}>{nivelAula.toUpperCase()}</strong>.<br/>
            Faça upgrade para acessar este conteúdo!
          </p>
          <button 
            onClick={() => navigate(-1)} 
            style={{padding: '12px 32px', backgroundColor: '#FF9800', border: 'none', color: '#000', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '15px'}}
          >
            ← Voltar para o curso
          </button>
        </div>
      </div>
    );
  }
  return (
    <div style={styles.appContainer} className="aula-app-container" onMouseMove={handleMouseMove}>
      <header style={styles.header} className="aula-header">
        {/* Branding Papirando Concursos no canto esquerdo (padrão) */}
        <div style={{display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', paddingLeft: '10px'}} onClick={() => navigate('/')} className="aula-brand">
          <img src="/logos/PNG.png" alt="Logo Papirando" style={{width: '35px', height: '35px', borderRadius: '50%'}} />
          <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
            <span style={{fontSize: '16px', color: '#9e040c', fontWeight: 'bold', letterSpacing: '1px'}}>PAPIRANDO</span>
            <span style={{fontSize: '6px', color: '#FFF', letterSpacing: '7px', marginTop: '-3px'}}>CONCURSOS</span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }} className="aula-header-right">

          {/* Badge premium: logo do preparatório + disciplina atual */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            background: 'linear-gradient(135deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.03) 100%)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: '14px',
            padding: '8px 18px 8px 10px',
            backdropFilter: 'blur(8px)',
            boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
          }}>
            {/* Logo do preparatório */}
            {prepLogo && (prepLogo.startsWith('http') || prepLogo.startsWith('data:')) ? (
              <img
                src={prepLogo}
                alt={prepNome}
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '8px',
                  objectFit: 'cover',
                  border: '2px solid rgba(255,255,255,0.15)',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.5)',
                  flexShrink: 0,
                }}
              />
            ) : prepLogo ? (
              <span style={{ fontSize: '28px' }}>{prepLogo}</span>
            ) : null}

            {/* Disciplina + rótulo do preparatório */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
              <span style={{
                fontSize: '16px',
                fontWeight: '800',
                color: '#FFFFFF',
                letterSpacing: '0.2px',
                lineHeight: 1.2,
                whiteSpace: 'nowrap',
              }}>
                {disciplina?.nome || disciplinaId?.replace('_', ' ').toUpperCase()}
              </span>
              <span style={{
                fontSize: '9px',
                fontWeight: '600',
                color: 'rgba(255,255,255,0.45)',
                letterSpacing: '2px',
                textTransform: 'uppercase',
              }}>
                {prepNome || preparatorioId?.replace('_', ' ').toUpperCase()}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }} className="aula-header-buttons">
            
            {/* Badge de Expiração */}
            {user && (
              <div style={{
                backgroundColor: '#1C1C1C',
                color: '#E0E0E0',
                padding: '6px 12px',
                borderRadius: '20px',
                fontSize: '12px',
                fontWeight: '500',
                display: 'flex',
                alignItems: 'center',
                border: '1px solid #333',
                marginRight: '8px'
              }}>
                {dataExpiracao ? `expira em ${new Date(dataExpiracao).toLocaleDateString('pt-BR')}` : 'Vitalício'}
              </div>
            )}

            {/* Botão Atalho Banco de Questões (Abre em Nova Guia) */}
            <button
              onClick={() => window.open('/questoes', '_blank', 'noopener,noreferrer')}
              title="Abrir Banco de Questões em uma nova guia para resolver questões enquanto assiste a aula"
              style={{
                ...styles.backButton,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: 'rgba(33, 150, 243, 0.12)',
                borderColor: 'rgba(33, 150, 243, 0.4)',
                color: '#64B5F6',
                fontWeight: '600'
              }}
              className="back-btn"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
                <line x1="12" y1="17" x2="12.01" y2="17"></line>
              </svg>
              <span>Questões ↗</span>
            </button>

            <button 
              onClick={() => navigate(`/preparatorio/${carreiraId}/${preparatorioId}`)} 
              style={styles.backButton}
              className="back-btn"
            >
              ← Voltar
            </button>
            <button 
              onClick={() => navigate('/')} 
              style={styles.backButton}
              className="back-btn"
            >
              🏠
            </button>
          </div>
        </div>
      </header>

      <div style={styles.mainContainer} className="aula-main-container">
        <div style={styles.playerSection} className="player-section">

          {/* Título da Aula acima do player */}
          {aulaPlaying?.titulo && (
            <div style={{
              width: '100%',
              maxWidth: '1000px',
              marginBottom: '14px',
              padding: '0 4px',
              display: 'flex',
              alignItems: 'flex-start',
              flexDirection: 'column',
              gap: '4px',
              flexShrink: 0
            }}>
              <p style={{
                margin: 0,
                fontSize: '11px',
                color: '#E50914',
                fontWeight: '700',
                textTransform: 'uppercase',
                letterSpacing: '1.5px'
              }}>
                {disciplina?.nome || ''}
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: '12px' }}>
                <h2 style={{
                  margin: 0,
                  fontSize: '18px',
                  fontWeight: '800',
                  color: '#F5F5F5',
                  lineHeight: '1.35',
                  letterSpacing: '0.2px'
                }}>
                  {aulaPlaying.titulo}
                </h2>
                <button
                  onClick={toggleMarcarConcluida}
                  disabled={salvandoManual}
                  style={{
                    backgroundColor: (aulaConcluidaRef.current || progressoAulas[aulaId]?.concluida) ? '#28a745' : 'transparent',
                    color: (aulaConcluidaRef.current || progressoAulas[aulaId]?.concluida) ? '#fff' : '#ccc',
                    border: (aulaConcluidaRef.current || progressoAulas[aulaId]?.concluida) ? '1px solid #28a745' : '1px solid #666',
                    padding: '6px 12px',
                    borderRadius: '4px',
                    fontSize: '12px',
                    fontWeight: '600',
                    cursor: salvandoManual ? 'wait' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    transition: 'all 0.2s',
                    whiteSpace: 'nowrap',
                    opacity: salvandoManual ? 0.7 : 1
                  }}
                  onMouseOver={(e) => {
                    if (!(aulaConcluidaRef.current || progressoAulas[aulaId]?.concluida) && !salvandoManual) {
                      e.target.style.backgroundColor = 'rgba(255,255,255,0.1)';
                    }
                  }}
                  onMouseOut={(e) => {
                    if (!(aulaConcluidaRef.current || progressoAulas[aulaId]?.concluida) && !salvandoManual) {
                      e.target.style.backgroundColor = 'transparent';
                    }
                  }}
                >
                  {(aulaConcluidaRef.current || progressoAulas[aulaId]?.concluida) ? '✓ Concluída' : 'Marcar como concluída'}
                </button>
              </div>
            </div>
          )}

          {isIOS ? (
            /* ── iOS Safari: iframe nativo com fake-fullscreen via CSS ── */
            <div style={{
              position: iosFullscreen ? 'fixed' : 'relative',
              top: iosFullscreen ? 0 : 'auto',
              left: iosFullscreen ? 0 : 'auto',
              width: iosFullscreen ? '100vw' : '100%',
              height: iosFullscreen ? '100vh' : undefined,
              paddingBottom: iosFullscreen ? '0' : '56.25%',
              zIndex: iosFullscreen ? 9999 : 'auto',
              backgroundColor: '#000',
              borderRadius: iosFullscreen ? 0 : '12px',
              overflow: 'hidden',
            }}>
              {videoId ? (
                <iframe
                  ref={iosIframeRef}
                  key={videoId}
                  src={`https://www.youtube-nocookie.com/embed/${videoId}?playsinline=1&rel=0&modestbranding=1&controls=0&iv_load_policy=3&showinfo=0&cc_load_policy=0&cc_lang_pref=none&hl=pt&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
                  style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 'none' }}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  title="Vídeo da Aula"
                />
              ) : (
                <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#666', fontSize: '14px' }}>
                  Carregando vídeo...
                </div>
              )}

              {/* Estilos dinâmicos para orientação: na vertical (portrait) o logo fica gigante, então bloqueamos a metade de baixo inteira */}
              <style>{`
                .ios-blocker-top {
                  position: absolute; top: 0; left: 0; right: 0;
                  height: 25%; background-color: transparent;
                  z-index: 20; pointer-events: auto;
                }
                .ios-blocker-bottom-right {
                  position: absolute; bottom: 0; right: 0;
                  width: 30%; height: 20%; background-color: transparent;
                  z-index: 20; pointer-events: auto;
                }
                .ios-blocker-bottom-left {
                  position: absolute; bottom: 0; left: 0;
                  width: 30%; height: 20%; background-color: transparent;
                  z-index: 20; pointer-events: auto;
                }
                @media (orientation: portrait) {
                  .ios-blocker-bottom-right {
                    width: 100%;
                    height: 50%; /* Bloqueia da metade para baixo na vertical */
                  }
                  .ios-blocker-bottom-left {
                    display: none;
                  }
                }
              `}</style>

              {/* 1) TOPO: bloqueia título/canal */}
              <div className="ios-blocker-top" onClick={handleShowIosControls} onTouchStart={handleShowIosControls} />

              {/* 2) CANTO INFERIOR DIREITO: bloqueia logo do YouTube (expande para 50% na vertical) */}
              <div className="ios-blocker-bottom-right" onClick={handleShowIosControls} onTouchStart={handleShowIosControls} />

              {/* 3) CANTO INFERIOR ESQUERDO: bloqueia ícone de copiar link */}
              <div className="ios-blocker-bottom-left" onClick={handleShowIosControls} onTouchStart={handleShowIosControls} />

              {/* 4) BOTÃO TELA CHEIA — fake fullscreen via CSS (iOS não suporta iframe.requestFullscreen) */}
              <button
                onClick={() => {
                  setIosFullscreen(f => !f);
                  handleShowIosControls();
                }}
                style={{
                  position: 'absolute',
                  top: '12px',
                  right: '12px',
                  zIndex: 30,
                  background: 'rgba(0,0,0,0.60)',
                  border: '1px solid rgba(255,255,255,0.4)',
                  color: '#FFF',
                  fontSize: '18px',
                  borderRadius: '6px',
                  padding: '7px 11px',
                  cursor: 'pointer',
                  lineHeight: 1,
                  opacity: showIosControls ? 1 : 0,
                  pointerEvents: showIosControls ? 'auto' : 'none',
                  transition: 'opacity 0.3s ease-in-out',
                }}
                title={iosFullscreen ? 'Sair da Tela Cheia' : 'Tela Cheia'}
              >
                {iosFullscreen ? '❐' : '⛶'}
              </button>

              {/* 5) BARRA DE NAVEGAÇÃO CUSTOMIZADA PARA IOS */}
              <div 
                onClick={handleShowIosControls}
                onTouchStart={handleShowIosControls}
                style={{
                  position: 'absolute',
                  bottom: iosFullscreen ? '8%' : '4%', // Fica um pouco acima do bloqueador gigante
                  left: '2%',
                  right: '2%',
                  zIndex: 30,
                  background: 'rgba(0,0,0,0.85)',
                  border: '1px solid rgba(255,255,255,0.15)',
                  borderRadius: '8px',
                  padding: '10px 15px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  pointerEvents: showIosControls ? 'auto' : 'none',
                  opacity: showIosControls ? 1 : 0,
                  transition: 'opacity 0.3s ease-in-out',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
                }}
              >
                <button 
                  onClick={irParaAulaAnterior} 
                  disabled={!temAnterior}
                  style={{
                    ...styles.modernControlButton, 
                    background: 'rgba(255,255,255,0.1)', 
                    padding: '5px 10px',
                    opacity: temAnterior ? 1 : 0.3,
                    cursor: temAnterior ? 'pointer' : 'not-allowed',
                    fontSize: '18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="19 20 9 12 19 4 19 20"></polygon><line x1="5" y1="19" x2="5" y2="5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"></line></svg>
                </button>

                <button 
                  onClick={handleBackward} 
                  style={{...styles.modernControlButton, background: 'rgba(255,255,255,0.1)', padding: '5px 10px', display: 'flex', alignItems: 'center', gap: '4px'}}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><polyline points="3 3 3 8 8 8"></polyline></svg> 10s
                </button>
                
                <div style={{...styles.modernProgressContainer, flex: 1, margin: 0}}>
                  <input
                    type="range"
                    min="0"
                    max={duracao || 0}
                    value={tempoAtual}
                    onMouseDown={handleSeekStart}
                    onChange={handleSeekChange}
                    onMouseUp={handleSeekEnd}
                    onTouchStart={handleSeekStart}
                    onTouchEnd={handleSeekEnd}
                    onMouseMove={handleProgressMouseMove}
                    onMouseEnter={handleProgressMouseMove}
                    onMouseLeave={handleProgressMouseLeave}
                    style={{...styles.modernProgressSlider, height: '24px'}}
                    step="0.1"
                  />
                  {/* Tooltip de prévia do minuto exato */}
                  {(isHoveringProgress || isSeeking) && duracao > 0 && (
                    <div
                      style={{
                        position: 'absolute',
                        bottom: '30px',
                        left: `${Math.max(4, Math.min(96, isSeeking ? (duracao > 0 ? (tempoAtual / duracao) * 100 : 0) : hoverProgressPos))}%`,
                        transform: 'translateX(-50%)',
                        backgroundColor: 'rgba(15, 15, 20, 0.95)',
                        border: '1px solid rgba(255, 255, 255, 0.25)',
                        color: '#FFFFFF',
                        fontSize: '12px',
                        fontWeight: '700',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        whiteSpace: 'nowrap',
                        pointerEvents: 'none',
                        zIndex: 15,
                        boxShadow: '0 4px 14px rgba(0,0,0,0.8)',
                        letterSpacing: '0.5px',
                        backdropFilter: 'blur(8px)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        transition: 'left 0.05s ease-out'
                      }}
                    >
                      <span>{formatarTempo(isSeeking ? tempoAtual : (hoverProgressTime !== null ? hoverProgressTime : tempoAtual))}</span>
                      <div
                        style={{
                          position: 'absolute',
                          top: '100%',
                          left: '50%',
                          transform: 'translateX(-50%)',
                          width: 0,
                          height: 0,
                          borderLeft: '5px solid transparent',
                          borderRight: '5px solid transparent',
                          borderTop: '5px solid rgba(15, 15, 20, 0.95)'
                        }}
                      />
                    </div>
                  )}
                  <div style={{
                    ...styles.modernProgressBase,
                    height: (isHoveringProgress || isSeeking) ? '6px' : '4px',
                    transition: 'height 0.15s ease'
                  }}>
                    {(isHoveringProgress && !isSeeking) && (
                      <div 
                        style={{ 
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          height: '100%',
                          width: `${hoverProgressPos}%`,
                          backgroundColor: 'rgba(255, 255, 255, 0.3)',
                          borderRadius: '2px',
                          pointerEvents: 'none'
                        }} 
                      />
                    )}
                    <div style={{ ...styles.modernProgressFill, width: `${(tempoAtual / duracao) * 100 || 0}%`, position: 'relative', zIndex: 2 }} />
                    <div style={{ 
                      ...styles.modernProgressHandle, 
                      left: `${(tempoAtual / duracao) * 100 || 0}%`, 
                      zIndex: 3,
                      transform: (isHoveringProgress || isSeeking) ? 'translate(-50%, -50%) scale(1.25)' : 'translate(-50%, -50%)',
                      transition: 'transform 0.15s ease'
                    }} />
                  </div>
                </div>

                <button 
                  onClick={handleForward} 
                  style={{...styles.modernControlButton, background: 'rgba(255,255,255,0.1)', padding: '5px 10px', display: 'flex', alignItems: 'center', gap: '4px'}}
                >
                  10s <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><polyline points="21 3 21 8 16 8"></polyline></svg>
                </button>

                <button 
                  onClick={irParaProximaAula} 
                  disabled={!temProxima}
                  style={{
                    ...styles.modernControlButton, 
                    background: 'rgba(255,255,255,0.1)', 
                    padding: '5px 10px',
                    opacity: temProxima ? 1 : 0.3,
                    cursor: temProxima ? 'pointer' : 'not-allowed',
                    fontSize: '18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 4 15 12 5 20 5 4"></polygon><line x1="19" y1="5" x2="19" y2="19" stroke="currentColor" strokeWidth="2" strokeLinecap="round"></line></svg>
                </button>
              </div>
            </div>
          ) : (
            /* ── Desktop/Android: player customizado com controles próprios ── */
            <div 
              ref={containerRef} 
              style={styles.playerContainer}
              className="player-container"
              onMouseEnter={() => setShowControls(true)}
              onMouseLeave={() => !isFullscreen && setShowControls(false)}
            >
              {/* React nunca vai destruir isso, a gente destrói o iframe interno via innerHTML = '' */}
              <div ref={playerContainerRef} style={styles.player}></div>
              
              {/* Camadas de bloqueio para evitar saída para o YouTube */}
              <div style={isFullscreen ? styles.blockTopFullscreen : styles.blockTop}></div>
              <div style={styles.blockBottomRight}></div>
              <div 
                style={{
                  ...styles.blockFull,
                  pointerEvents: (!isIOS && playerReady) ? 'auto' : (isPlaying ? 'auto' : 'none')
                }} 
                onClick={togglePlayPause}
                onDoubleClick={() => {
                  if (isFullscreen) {
                    sairTelaCheia();
                  } else {
                    entrarTelaCheia();
                  }
                }}
              ></div>

              {shortcutOsd && (
                <div style={styles.shortcutOsdPill}>
                  {shortcutOsd}
                </div>
              )}
              
              {/* Overlay de Controles Moderno */}
              <div 
                style={{
                  ...styles.controlsOverlay,
                  opacity: showControls || !isPlaying ? 1 : 0,
                  pointerEvents: 'none'
                }}
              >
                {/* Botão Central de Play/Pause */}
                <div 
                  style={{
                    ...styles.centerPlayButton, 
                    pointerEvents: (!isIOS && playerReady) ? 'auto' : (isPlaying ? 'auto' : 'none')
                  }} 
                  onClick={togglePlayPause}
                >
                  {isPlaying ? null : <span style={styles.centerPlayIcon}>▶</span>}
                </div>

                {/* Barra de Controles Inferior */}
                <div style={{...styles.bottomControlsBar, pointerEvents: 'auto'}}>
                  {/* Barra de Progresso */}
                  <div style={styles.modernProgressContainer}>
                    <input
                      type="range"
                      min="0"
                      max={duracao || 0}
                      value={tempoAtual}
                      onMouseDown={handleSeekStart}
                      onChange={handleSeekChange}
                      onMouseUp={handleSeekEnd}
                      onTouchStart={handleSeekStart}
                      onTouchEnd={handleSeekEnd}
                      onMouseMove={handleProgressMouseMove}
                      onMouseEnter={handleProgressMouseMove}
                      onMouseLeave={handleProgressMouseLeave}
                      style={styles.modernProgressSlider}
                      step="0.1"
                    />
                    {/* Tooltip de prévia do minuto exato */}
                    {(isHoveringProgress || isSeeking) && duracao > 0 && (
                      <div
                        style={{
                          position: 'absolute',
                          bottom: '30px',
                          left: `${Math.max(4, Math.min(96, isSeeking ? (duracao > 0 ? (tempoAtual / duracao) * 100 : 0) : hoverProgressPos))}%`,
                          transform: 'translateX(-50%)',
                          backgroundColor: 'rgba(15, 15, 20, 0.95)',
                          border: '1px solid rgba(255, 255, 255, 0.25)',
                          color: '#FFFFFF',
                          fontSize: '12px',
                          fontWeight: '700',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          whiteSpace: 'nowrap',
                          pointerEvents: 'none',
                          zIndex: 15,
                          boxShadow: '0 4px 14px rgba(0,0,0,0.8)',
                          letterSpacing: '0.5px',
                          backdropFilter: 'blur(8px)',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          transition: 'left 0.05s ease-out'
                        }}
                      >
                        <span>{formatarTempo(isSeeking ? tempoAtual : (hoverProgressTime !== null ? hoverProgressTime : tempoAtual))}</span>
                        <div
                          style={{
                            position: 'absolute',
                            top: '100%',
                            left: '50%',
                            transform: 'translateX(-50%)',
                            width: 0,
                            height: 0,
                            borderLeft: '5px solid transparent',
                            borderRight: '5px solid transparent',
                            borderTop: '5px solid rgba(15, 15, 20, 0.95)'
                          }}
                        />
                      </div>
                    )}
                    <div style={{
                      ...styles.modernProgressBase,
                      height: (isHoveringProgress || isSeeking) ? '6px' : '4px',
                      transition: 'height 0.15s ease'
                    }}>
                      {/* Barra fantasma translúcida até a posição do ponteiro */}
                      {(isHoveringProgress && !isSeeking) && (
                        <div 
                          style={{ 
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            height: '100%',
                            width: `${hoverProgressPos}%`,
                            backgroundColor: 'rgba(255, 255, 255, 0.3)',
                            borderRadius: '2px',
                            pointerEvents: 'none'
                          }} 
                        />
                      )}
                      <div style={{ ...styles.modernProgressFill, width: `${progressoPercentual}%`, position: 'relative', zIndex: 2 }} />
                      <div style={{ 
                        ...styles.modernProgressHandle, 
                        left: `${progressoPercentual}%`, 
                        zIndex: 3,
                        transform: (isHoveringProgress || isSeeking) ? 'translate(-50%, -50%) scale(1.25)' : 'translate(-50%, -50%)',
                        transition: 'transform 0.15s ease'
                      }} />
                    </div>
                  </div>

                  <div style={styles.controlsRow}>
                    <div style={styles.controlsGroupLeft}>
                      <button 
                        onClick={irParaAulaAnterior} 
                        style={{
                          ...styles.modernControlButton,
                          opacity: temAnterior ? 0.9 : 0.3,
                          cursor: temAnterior ? 'pointer' : 'not-allowed',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }} 
                        disabled={!temAnterior}
                        title="Aula Anterior"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="19 20 9 12 19 4 19 20"></polygon><line x1="5" y1="19" x2="5" y2="5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"></line></svg>
                      </button>
                      <button onClick={togglePlayPause} style={{...styles.modernControlButton, display: 'flex', alignItems: 'center', justifyContent: 'center'}} title={isPlaying ? 'Pausar' : 'Reproduzir'}>
                        {isPlaying ? (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>
                        ) : (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                        )}
                      </button>
                      <button 
                        onClick={irParaProximaAula} 
                        style={{
                          ...styles.modernControlButton,
                          opacity: temProxima ? 0.9 : 0.3,
                          cursor: temProxima ? 'pointer' : 'not-allowed',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }} 
                        disabled={!temProxima}
                        title="Próxima Aula"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 4 15 12 5 20 5 4"></polygon><line x1="19" y1="5" x2="19" y2="19" stroke="currentColor" strokeWidth="2" strokeLinecap="round"></line></svg>
                      </button>
                      
                      <button onClick={handleBackward} style={{...styles.modernControlButton, display: 'flex', alignItems: 'center', justifyContent: 'center'}} title="-10 segundos">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><polyline points="3 3 3 8 8 8"></polyline></svg>
                      </button>
                      <button onClick={handleForward} style={{...styles.modernControlButton, display: 'flex', alignItems: 'center', justifyContent: 'center'}} title="+10 segundos">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><polyline points="21 3 21 8 16 8"></polyline></svg>
                      </button>

                      <div 
                        style={styles.modernVolumeGroup}
                        onMouseEnter={() => setIsVolumeHovered(true)}
                        onMouseLeave={() => setIsVolumeHovered(false)}
                      >
                        <button onClick={handleMute} style={styles.modernControlButton}>
                          {muted || volume === 0 ? '🔇' : volume < 50 ? '🔉' : '🔊'}
                        </button>
                        <div style={{
                          ...styles.volumeSliderWrapper,
                          width: isVolumeHovered ? '80px' : '0px',
                          opacity: isVolumeHovered ? 1 : 0
                        }}>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={volume}
                            onChange={handleVolumeChange}
                            onMouseUp={(e) => e.currentTarget.blur()}
                            onTouchEnd={(e) => e.currentTarget.blur()}
                            style={styles.modernVolumeSlider}
                          />
                        </div>
                      </div>

                      <div style={styles.modernTimeDisplay}>
                        <span style={styles.timeCurrent}>{formatarTempo(tempoAtual)}</span>
                        <span style={styles.timeDivider}>/</span>
                        <span style={styles.timeTotal}>{formatarTempo(duracao)}</span>
                      </div>
                    </div>

                    <div style={styles.controlsGroupRight}>
                      <div 
                        style={{...styles.speedSelectorWrapper, cursor: 'pointer'}}
                        onClick={() => setShowSpeedMenu(prev => !prev)}
                      >
                        <span style={styles.speedLabel}>{velocidade}x</span>
                        {showSpeedMenu && (
                          <div style={styles.speedMenuOverlay}>
                            {velocidades.map(v => (
                              <div
                                key={v}
                                onClick={(e) => { e.stopPropagation(); mudarVelocidade(v); setShowSpeedMenu(false); }}
                                style={{
                                  ...styles.speedMenuItem,
                                  backgroundColor: velocidade === v
                                    ? (v === 0.67 ? 'rgba(229, 9, 20, 0.2)' : 'rgba(33, 150, 243, 0.2)')
                                    : 'transparent',
                                  color: v === 0.67
                                    ? (velocidade === v ? '#ff4d4d' : '#E50914')
                                    : (velocidade === v ? '#2196F3' : '#FFF'),
                                  fontWeight: velocidade === v ? 'bold' : 'normal',
                                }}
                                onMouseEnter={(e) => {
                                  if (velocidade !== v) e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)';
                                }}
                                onMouseLeave={(e) => {
                                  if (velocidade !== v) e.currentTarget.style.backgroundColor = 'transparent';
                                }}
                              >
                                {v}x
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {!isFullscreen ? (
                        <button onClick={entrarTelaCheia} style={styles.modernControlButton} title="Tela Cheia">⛶</button>
                      ) : (
                        <button onClick={sairTelaCheia} style={styles.modernControlButton} title="Sair da Tela Cheia">❐</button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Caixa de anotações posicionada logo abaixo do player de vídeo */}
          <div style={{
            width: '100%',
            maxWidth: '1000px',
            marginTop: '24px',
            backgroundColor: '#0c0c0c',
            border: '1px solid #1a1a1a',
            borderRadius: '12px',
            padding: '20px',
            boxShadow: '0 8px 30px rgba(0,0,0,0.5)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            flexShrink: 0
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 'bold', color: '#FFF', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg> Minhas Anotações
              </h3>
              <span style={{ fontSize: '11px', color: salvandoAnotacao ? '#FF9800' : '#4CAF50', fontWeight: '600' }}>
                {salvandoAnotacao ? 'Salvando...' : 'Salvo automaticamente'}
              </span>
            </div>
            <textarea
              placeholder="Digite aqui suas anotações sobre esta aula... Tudo o que você escrever aqui é salvo automaticamente no seu perfil!"
              value={anotacao}
              onChange={(e) => setAnotacao(e.target.value)}
              style={{
                width: '100%',
                height: '160px',
                backgroundColor: '#050505',
                border: '1px solid #222',
                borderRadius: '8px',
                color: '#FFF',
                padding: '12px',
                fontSize: '14px',
                lineHeight: '1.6',
                resize: 'vertical',
                outline: 'none',
                fontFamily: 'inherit',
                transition: 'border-color 0.2s',
              }}
              onFocus={(e) => e.target.style.borderColor = '#E50914'}
              onBlur={(e) => e.target.style.borderColor = '#222'}
            />
          </div>
        </div>

        <div style={styles.listaSection}>
          {sidebarView === 'main' ? (
            <>
              <div style={styles.sidebarHeaderMain}>
                <h2 style={styles.sidebarTitle}>Selecione o conteúdo</h2>

                <div style={styles.subTabsContainer}>
                  <button 
                    onClick={() => setActiveSubTab('video')} 
                    style={{...styles.subTabButton, ...(activeSubTab === 'video' ? styles.subTabActive : {})}}
                  >
                    <span style={styles.subTabIcon}>▶</span> Vídeo
                  </button>
                  <button 
                    onClick={() => setActiveSubTab('pdf')} 
                    style={{...styles.subTabButton, ...(activeSubTab === 'pdf' ? styles.subTabActive : {})}}
                  >
                    PDF
                  </button>
                  <button 
                    onClick={() => window.open('/questoes', '_blank', 'noopener,noreferrer')} 
                    title="Abrir Banco de Questões em uma nova guia para treinar os assuntos"
                    style={{
                      ...styles.subTabButton,
                      backgroundColor: 'rgba(33, 150, 243, 0.15)',
                      borderColor: 'rgba(33, 150, 243, 0.4)',
                      color: '#90CAF9',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    Questões ↗
                  </button>
                </div>
              </div>

              <div style={styles.selectionCardsContainer}>
                <div className="selector-card" onClick={() => { setSidebarSearchTerm(''); setSidebarView('disciplinas'); }}>
                  <div style={styles.selectorCardLabel}>DISCIPLINA</div>
                  <div style={styles.selectorCardValue}>
                    <span>{browsingDisciplina?.nome || 'Carregando...'}</span>
                    <span style={styles.selectorCardArrow}>›</span>
                  </div>
                  <div style={styles.progressContainer}>
                    {(() => {
                      const pct = progressoGeral.disciplinas[browsingDisciplinaId] || 0;
                      return <div style={{...styles.progressBar, width: `${pct}%`}}></div>;
                    })()}
                  </div>
                </div>

                <div className="selector-card" onClick={() => { setSidebarSearchTerm(''); setSidebarView('modulos'); }}>
                  <div style={styles.selectorCardLabel}>TÓPICO</div>
                  <div style={styles.selectorCardValue}>
                    <span>{browsingModulo?.nome || 'Carregando...'}</span>
                    <span style={styles.selectorCardArrow}>›</span>
                  </div>
                  <div style={styles.progressContainer}>
                    {(() => {
                      const pct = progressoGeral.modulos[browsingModuloId] || 0;
                      return <div style={{...styles.progressBar, width: `${pct}%`, backgroundColor: '#4CAF50'}}></div>;
                    })()}
                  </div>
                </div>
              </div>

              <div style={styles.searchContainer}>
                <div style={styles.searchWrapper}>
                  <input 
                    type="text" 
                    placeholder="Pesquisar por aula" 
                    style={styles.searchInput}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                  <span style={styles.searchIcon}>🔍</span>
                </div>
              </div>

              <div style={styles.listaAulas}>
                {activeSubTab === 'video' && listaAulas
                  .filter(a => a.titulo.toLowerCase().includes(searchTerm.toLowerCase()))
                  .map((aula, index) => {
                    const isSelected = String(aula.id) === String(aulaId);
                    const progresso = progressoAulas[aula.id];
                    const concluida = progresso?.concluida;

                    return (
                      <div
                        key={aula.id}
                        className="aula-item-modern"
                        style={{...styles.itemAula, ...(isSelected ? styles.itemAulaSelected : {})}}
                        onClick={() => {
                          navigate(`/aula/${carreiraId}/${preparatorioId}/${browsingDisciplinaId}/${browsingModuloId}/${aula.id}`);
                        }}
                      >
                        <div style={styles.itemAulaLeft}>
                          <div style={{...styles.checkCircle, ...(concluida ? styles.checkCircleActive : {})}}>
                            {concluida && (
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="20 6 9 17 4 12"></polyline>
                              </svg>
                            )}
                          </div>
                          <div style={styles.itemAulaInfo}>
                            <span style={{...styles.itemAulaTitulo, ...(isSelected ? styles.itemAulaTituloSelected : {})}}>
                              {index + 1} - {aula.titulo}
                            </span>
                            <span style={styles.itemAulaDuracao}>
                              {aula.duracao
                                ? (typeof aula.duracao === 'number'
                                    ? formatarTempo(aula.duracao)
                                    : aula.duracao)
                                : '--:--'}
                            </span>
                          </div>
                        </div>
                        <div style={styles.itemAulaRight}>
                          <button style={styles.moreButton}>⋮</button>
                        </div>
                      </div>
                    );
                  })}

                {activeSubTab === 'pdf' && (
                  <div style={{padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px'}}>
                    {/* 1. PDF Específico da Aula */}
                    <div>
                      <h3 style={{fontSize: '13px', fontWeight: 'bold', color: '#FFF', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: '6px'}}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg> PDF desta Aula
                      </h3>
                      {aulaPlaying?.pdf_url ? (
                        <a 
                          href={aulaPlaying.pdf_url} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          style={{
                            display: 'block',
                            padding: '12px', 
                            backgroundColor: '#E50914', 
                            color: '#FFF', 
                            borderRadius: '8px', 
                            textDecoration: 'none', 
                            textAlign: 'center', 
                            fontWeight: 'bold',
                            fontSize: '13px',
                            boxShadow: '0 4px 12px rgba(229,9,20,0.2)'
                          }}
                        >
                          Abrir PDF da Aula
                        </a>
                      ) : (
                        <div style={{backgroundColor: 'rgba(255,255,255,0.02)', border: '1px dashed #333', borderRadius: '8px', padding: '15px', textAlign: 'center', color: '#666', fontSize: '12px'}}>
                          Nenhum PDF específico associado a esta videoaula.
                        </div>
                      )}
                    </div>

                    {/* 2. Materiais de Apoio do Preparatório */}
                    <div style={{borderTop: '1px solid #222', paddingTop: '15px'}}>
                      <h3 style={{fontSize: '13px', fontWeight: 'bold', color: '#FFF', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: '6px'}}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg> Materiais de Apoio (Curso)
                      </h3>
                      {docsDoPreparatorio.length > 0 ? (
                        <div style={{display: 'flex', flexDirection: 'column', gap: '10px'}}>
                          {docsDoPreparatorio.map(doc => {
                            const isBasico = planoUsuario === 'basico';
                            
                            const linkStyle = {
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              padding: '10px 12px',
                              backgroundColor: 'rgba(255,255,255,0.03)',
                              border: '1px solid #222',
                              borderRadius: '8px',
                              textDecoration: 'none',
                              color: isBasico ? '#555' : '#FFF',
                              cursor: isBasico ? 'not-allowed' : 'pointer',
                              transition: 'all 0.2s',
                              position: 'relative',
                              overflow: 'hidden'
                            };

                            return (
                              <div key={doc.id} style={{ position: 'relative' }}>
                                {isBasico ? (
                                  <div 
                                    style={linkStyle}
                                    title="Exclusivo para assinantes do plano Médio ou Premium"
                                  >
                                    <span style={{fontSize: '18px', opacity: 0.5}}>
                                      {doc.categoria === 'Simulado' ? '📝' : doc.categoria === 'Apostila' ? '📚' : doc.categoria === 'Edital' ? '⚖️' : '📎'}
                                    </span>
                                    <div style={{flex: 1, overflow: 'hidden'}}>
                                      <div style={{fontSize: '12px', fontWeight: 'bold', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', opacity: 0.5}}>
                                        {doc.tituloLimpo}
                                      </div>
                                      <div style={{fontSize: '10px', color: '#ffb300', fontWeight: 'bold'}}>
                                        🔒 MÉDIO / PREMIUM
                                      </div>
                                    </div>
                                  </div>
                                ) : (
                                  <a 
                                    href={doc.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={linkStyle}
                                    className="prep-doc-link-sidebar"
                                  >
                                    <span style={{fontSize: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#888'}}>
                                      {doc.categoria === 'Simulado' ? (
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                                      ) : doc.categoria === 'Apostila' ? (
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
                                      ) : doc.categoria === 'Edital' ? (
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
                                      ) : (
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path></svg>
                                      )}
                                    </span>
                                    <div style={{flex: 1, overflow: 'hidden'}}>
                                      <div style={{fontSize: '12px', fontWeight: 'bold', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap'}}>
                                        {doc.tituloLimpo}
                                      </div>
                                      <div style={{fontSize: '10px', color: '#666'}}>
                                        {doc.categoria} • Abrir
                                      </div>
                                    </div>
                                  </a>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div style={{backgroundColor: 'rgba(255,255,255,0.02)', border: '1px dashed #333', borderRadius: '8px', padding: '15px', textAlign: 'center', color: '#666', fontSize: '12px'}}>
                          Nenhum material de apoio cadastrado para este preparatório.
                        </div>
                      )}
                    </div>
                  </div>
                )}


              </div>
            </>
          ) : sidebarView === 'disciplinas' ? (
            <>
              <div style={styles.sidebarHeaderSub}>
                <button className="back-button-sub-modern" onClick={() => setSidebarView('main')}>
                  <span style={{fontSize: '20px'}}>‹</span> Voltar
                </button>
                <h2 style={styles.sidebarViewTitle}>Disciplinas</h2>
              </div>
              <div style={styles.searchContainer}>
                <div style={styles.searchWrapper}>
                  <input 
                    type="text" 
                    placeholder="Pesquisar por disciplina" 
                    style={styles.searchInput}
                    value={sidebarSearchTerm}
                    onChange={(e) => setSidebarSearchTerm(e.target.value)}
                  />
                  <span style={styles.searchIcon}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                  </span>
                </div>
              </div>
              <div className="lista-section-container" style={styles.scrollableList}>
                {listaDisciplinas
                  .filter(d => d.nome.toLowerCase().includes(sidebarSearchTerm.toLowerCase()))
                  .map(d => (
                    <div 
                      key={d.id} 
                      className={`list-item-modern ${d.id === browsingDisciplinaId ? 'active' : ''}`}
                      onClick={(e) => {
                        // 1. Muda a view IMEDIATAMENTE (não pode ser bloqueado por async)
                        setBrowsingDisciplinaId(d.id);
                        setSidebarSearchTerm('');
                        setSidebarView('main');
                        // 2. Busca o primeiro módulo em background (não bloqueia a UI)
                        supabase
                          .from('modulos')
                          .select('id')
                          .eq('disciplina_id', d.id)
                          .order('ordem', { ascending: true })
                          .limit(1)
                          .single()
                          .then(({ data: firstM }) => {
                            if (firstM) setBrowsingModuloId(firstM.id);
                          })
                          .catch(() => {}); // falha silenciosa - UI já foi atualizada
                      }}
                    >
                      <div style={styles.listItemHeader}>
                        <div style={styles.listItemName}>{d.nome}</div>
                        <div style={styles.listItemProgress}>{progressoGeral.disciplinas[d.id] || 0}% concluído</div>
                      </div>
                      <div style={styles.progressContainer}>
                        <div style={{...styles.progressBar, width: `${progressoGeral.disciplinas[d.id] || 0}%`}}></div>
                      </div>
                    </div>
                  ))}
              </div>
            </>
          ) : (
            <>
              <div style={styles.sidebarHeaderSub}>
                <button className="back-button-sub-modern" onClick={() => setSidebarView('main')}>
                  <span style={{fontSize: '20px'}}>‹</span> Voltar
                </button>
                <h2 style={styles.sidebarViewTitle}>Tópicos</h2>
              </div>
              <div style={styles.searchContainer}>
                <div style={styles.searchWrapper}>
                  <input 
                    type="text" 
                    placeholder="Pesquisar por tópico" 
                    style={styles.searchInput}
                    value={sidebarSearchTerm}
                    onChange={(e) => setSidebarSearchTerm(e.target.value)}
                  />
                  <span style={styles.searchIcon}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                  </span>
                </div>
              </div>
              <div className="lista-section-container" style={styles.scrollableList}>
                {listaModulos
                  .filter(m => m.nome.toLowerCase().includes(sidebarSearchTerm.toLowerCase()))
                  .map(m => (
                    <div 
                      key={m.id} 
                      className={`list-item-modern ${m.id === browsingModuloId ? 'active' : ''}`}
                      onClick={() => {
                        // Muda a view IMEDIATAMENTE, sem async (não pode travar)
                        setBrowsingModuloId(m.id);
                        setSidebarSearchTerm('');
                        setSidebarView('main');
                      }}
                    >
                      <div style={styles.listItemHeader}>
                        <div style={styles.listItemName}>{m.nome}</div>
                        <div style={styles.listItemProgress}>{progressoGeral.modulos[m.id] || 0}% concluído</div>
                      </div>
                      <div style={styles.progressContainer}>
                        <div style={{...styles.progressBar, width: `${progressoGeral.modulos[m.id] || 0}%`, backgroundColor: '#4CAF50'}}></div>
                      </div>
                    </div>
                  ))}
              </div>
            </>
          )}
        </div>
      </div>

      <style>{`
        iframe { width: 100% !important; height: 100% !important; position: absolute !important; top: 0 !important; left: 0 !important; }
        .ytp-gradient-top, .ytp-gradient-bottom, .ytp-chrome-top, .ytp-chrome-bottom, .ytp-title, .ytp-watermark, .ytp-youtube-button, .ytp-share-button { display: none !important; pointer-events: none !important; }
        .ytp-pause-overlay { display: none !important; } /* Esconde sugestões ao pausar */
        /* Esconde legendas/closed captions do YouTube */
        .ytp-caption-window-container, .ytp-caption-segment, .captions-text, .ytp-subtitles-button, .caption-window { display: none !important; visibility: hidden !important; opacity: 0 !important; }

        /* Estilos do Redesign da Barra Lateral */
        .selector-card {
          margin: 10px 20px;
          padding: 18px;
          background-color: #111;
          border-radius: 14px;
          cursor: pointer !important;
          border: 1px solid #222;
          transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
          user-select: none;
        }
        .selector-card:hover {
          background-color: #1A1A1A;
          border-color: #444;
          transform: translateY(-2px);
          box-shadow: 0 10px 20px rgba(0,0,0,0.4);
        }
        .selector-card:active {
          transform: translateY(0);
        }
        
        .list-item-modern {
          padding: 20px 24px;
          border-bottom: 1px solid #111;
          cursor: pointer !important;
          transition: all 0.2s;
          user-select: none;
        }
        .list-item-modern:hover {
          background-color: #151515;
        }
        .list-item-modern.active {
          background-color: #1A1A1A;
          border-left: 4px solid #2196F3;
        }

        .back-button-sub-modern {
          background: transparent;
          border: none;
          color: #2196F3;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer !important;
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 10px 0;
          transition: opacity 0.2s;
        }
        .back-button-sub-modern:hover {
          opacity: 0.8;
        }

        .aula-item-modern {
          cursor: pointer !important;
        }
        .aula-item-modern * {
          cursor: pointer !important;
        }

        /* Custom scrollbar for sidebar */
        .lista-section-container::-webkit-scrollbar {
          width: 6px;
        }
        .lista-section-container::-webkit-scrollbar-track {
          background: transparent;
        }
        .lista-section-container::-webkit-scrollbar-thumb {
          background: #333;
          border-radius: 10px;
        }
        .lista-section-container::-webkit-scrollbar-thumb:hover {
          background: #444;
        }
      `}</style>
    </div>
  );
}

const styles = {
  appContainer: {
    minHeight: '100vh',
    backgroundColor: '#0A0A0A',
    fontFamily: 'Segoe UI, Roboto, sans-serif',
    color: '#F5F5F5'
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '20px',
    padding: '16px 32px',
    backgroundColor: '#1A1A1A',
    borderBottom: '1px solid #333',
    position: 'sticky',
    top: 0,
    zIndex: 100
  },
  backButton: {
    padding: '8px 16px',
    backgroundColor: '#333',
    border: '1px solid #555',
    color: '#F5F5F5',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 'bold'
  },
  headerInfo: { flex: 1 },
  headerTitle: { fontSize: '18px', margin: 0, fontWeight: 'bold', color: '#F5F5F5' },
  headerSubtitulo: { fontSize: '12px', color: '#AAA', marginTop: '4px' },
  mainContainer: {
    display: 'flex',
    flexDirection: 'row',
    gap: '0',
    padding: '0',
    width: '100%',
    height: 'calc(100vh - 80px)', // Altura fixa descontando o header
    overflow: 'hidden'
  },
  playerSection: { 
    flex: 3, 
    padding: '32px',
    backgroundColor: '#050505',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    overflowY: 'auto'
  },
  playerContainer: {
    position: 'relative',
    width: '100%',
    maxWidth: '1000px',
    aspectRatio: '16 / 9',
    backgroundColor: '#000',
    borderRadius: '16px',
    overflow: 'hidden',
    boxShadow: '0 20px 50px rgba(0,0,0,0.8)',
    border: '1px solid #222',
    flexShrink: 0
  },
  player: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  blockTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '20%',
    backgroundColor: 'transparent',
    zIndex: 15,
  },
  blockTopFullscreen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '15%',
    backgroundColor: 'transparent',
    zIndex: 15,
  },
  blockBottomRight: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: '15%',
    height: '15%',
    backgroundColor: 'transparent',
    zIndex: 15,
  },
  blockFull: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
    zIndex: 14, // Fica entre o vídeo e os controles
    cursor: 'pointer'
  },
  shortcutOsdPill: {
    position: 'absolute',
    top: '20px',
    left: '50%',
    transform: 'translateX(-50%)',
    backgroundColor: 'rgba(15, 15, 15, 0.85)',
    color: '#FFF',
    padding: '8px 16px',
    borderRadius: '20px',
    fontSize: '14px',
    fontWeight: '600',
    letterSpacing: '0.3px',
    border: '1px solid rgba(255, 255, 255, 0.14)',
    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.45)',
    zIndex: 25,
    pointerEvents: 'none',
    userSelect: 'none',
    whiteSpace: 'nowrap',
  },
  
  // Novos Estilos Premium
  controlsOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: 'linear-gradient(to top, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0) 40%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.4) 100%)',
    zIndex: 20, // Fica por cima de tudo
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'flex-end',
    transition: 'opacity 0.3s ease',
    cursor: 'default'
  },
  centerPlayButton: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    width: '80px',
    height: '80px',
    backgroundColor: 'rgba(229, 9, 20, 0.9)',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    boxShadow: '0 0 30px rgba(229, 9, 20, 0.4)',
    transition: 'transform 0.2s ease, background-color 0.2s',
  },
  centerPlayIcon: {
    fontSize: '32px',
    color: '#FFF',
    marginLeft: '5px',
  },
  bottomControlsBar: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    padding: '20px',
    transition: 'opacity 0.3s ease',
  },
  modernProgressContainer: {
    position: 'relative',
    width: '100%',
    height: '24px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
  },
  modernProgressBase: {
    position: 'absolute',
    width: '100%',
    height: '4px',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: '2px',
    overflow: 'visible',
  },
  modernProgressFill: {
    height: '100%',
    backgroundColor: '#E50914',
    borderRadius: '2px',
  },
  modernProgressHandle: {
    position: 'absolute',
    top: '50%',
    transform: 'translate(-50%, -50%)',
    width: '14px',
    height: '14px',
    backgroundColor: '#E50914',
    borderRadius: '50%',
    boxShadow: '0 0 10px rgba(0,0,0,0.5)',
    zIndex: 3,
  },
  modernProgressSlider: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: '100%',
    height: '100%',
    margin: 0,
    opacity: 0,
    zIndex: 5,
    cursor: 'pointer',
  },
  controlsRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  controlsGroupLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '20px',
  },
  controlsGroupRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '20px',
  },
  modernControlButton: {
    backgroundColor: 'transparent',
    border: 'none',
    color: '#FFF',
    fontSize: '22px',
    cursor: 'pointer',
    padding: '5px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'transform 0.1s, color 0.2s',
    opacity: 0.9,
  },
  modernVolumeGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    groupHover: {
      width: '100px',
    }
  },
  volumeSliderWrapper: {
    width: '0px',
    overflow: 'hidden',
    transition: 'width 0.3s ease',
    display: 'flex',
    alignItems: 'center',
    // Simulando hover no container para expandir o volume
    ':hover': {
      width: '80px',
    }
  },
  modernVolumeSlider: {
    width: '70px',
    height: '4px',
    WebkitAppearance: 'none',
    backgroundColor: 'rgba(255,255,255,0.3)',
    borderRadius: '2px',
    outline: 'none',
    cursor: 'pointer',
  },
  modernTimeDisplay: {
    display: 'flex',
    gap: '5px',
    fontSize: '14px',
    fontWeight: '500',
    color: '#EEE',
  },
  timeCurrent: {},
  timeDivider: { color: '#888' },
  timeTotal: { color: '#AAA' },
  speedSelectorWrapper: {
    position: 'relative',
    padding: '4px 10px',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: '4px',
    cursor: 'pointer',
  },
  speedLabel: {
    fontSize: '13px',
    fontWeight: 'bold',
    color: '#FFF',
  },
  hiddenSpeedSelect: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    opacity: 0,
    cursor: 'pointer',
  },
  speedMenuOverlay: {
    position: 'absolute',
    bottom: '100%',
    left: '50%',
    transform: 'translateX(-50%)',
    marginBottom: '10px',
    backgroundColor: 'rgba(20, 20, 25, 0.85)',
    backdropFilter: 'blur(10px)',
    WebkitBackdropFilter: 'blur(10px)',
    border: '1px solid rgba(255, 255, 255, 0.08)',
    borderRadius: '8px',
    padding: '8px 0',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
    zIndex: 100,
    minWidth: '80px',
  },
  speedMenuItem: {
    padding: '8px 16px',
    color: '#EEE',
    fontSize: '14px',
    textAlign: 'center',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
  },
  
  modulosMenu: {
    backgroundColor: '#1A1A1A',
    maxHeight: '300px',
    overflowY: 'auto',
    borderBottom: '1px solid #333'
  },
  listaSection: { 
    flex: 1.2, // Aumentado ligeiramente para dar mais espaço
    backgroundColor: '#000', 
    borderRadius: '0', 
    overflow: 'hidden', 
    alignSelf: 'stretch', 
    position: 'sticky', 
    top: '80px', 
    borderLeft: '1px solid #222',
    display: 'flex',
    flexDirection: 'column',
    maxHeight: 'calc(100vh - 80px)'
  },
  sidebarHeaderMain: {
    padding: '14px 16px 6px 16px',
  },
  sidebarHeaderSub: {
    padding: '20px',
    display: 'flex',
    alignItems: 'center',
    gap: '15px',
    borderBottom: '1px solid #222',
  },
  sidebarViewTitle: {
    fontSize: '18px',
    fontWeight: '600',
    color: '#FFF',
    margin: 0,
  },
  backButtonSub: {
    backgroundColor: 'transparent',
    border: 'none',
    color: '#AAA',
    fontSize: '14px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '5px',
    padding: '5px 0',
  },
  sidebarTitle: {
    margin: '0 0 10px 0',
    fontSize: '18px',
    fontWeight: '700',
    color: '#FFF',
  },
  tabsContainer: {
    display: 'flex',
    borderBottom: '1px solid #222',
    marginBottom: '20px',
  },
  tabButton: {
    flex: 1,
    padding: '12px 0',
    backgroundColor: 'transparent',
    border: 'none',
    color: '#888',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
    position: 'relative',
    transition: 'color 0.3s',
  },
  tabButtonActive: {
    color: '#FFF',
    borderBottom: '2px solid #2196F3',
  },
  subTabsContainer: {
    display: 'flex',
    gap: '20px',
    marginBottom: '4px',
  },
  subTabButton: {
    backgroundColor: 'transparent',
    border: 'none',
    color: '#888',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
    padding: '8px 0',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    position: 'relative',
  },
  subTabActive: {
    color: '#2196F3',
    borderBottom: '2px solid #2196F3',
  },
  subTabIcon: {
    fontSize: '12px',
  },
  infoBox: {
    padding: '16px 20px',
    backgroundColor: 'transparent',
  },
  infoRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '8px',
  },
  infoLabel: {
    fontSize: '11px',
    color: '#666',
    fontWeight: '700',
    letterSpacing: '1px',
  },
  verTudo: {
    backgroundColor: 'transparent',
    border: 'none',
    color: '#2196F3',
    fontSize: '13px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
  },
  infoValue: {
    fontSize: '15px',
    fontWeight: '600',
    color: '#FFF',
    lineHeight: '1.4',
  },
  searchContainer: {
    padding: '6px 16px',
    marginBottom: '4px',
  },
  searchWrapper: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
  },
  searchInput: {
    width: '100%',
    padding: '9px 14px',
    backgroundColor: '#1A1A1A',
    border: '1px solid #333',
    borderRadius: '10px',
    color: '#FFF',
    fontSize: '13px',
    outline: 'none',
  },
  searchIcon: {
    position: 'absolute',
    right: '14px',
    color: '#666',
    fontSize: '15px',
  },
  listaAulas: { 
    flex: 1,
    overflowY: 'auto',
    padding: '0 8px',
  },
  itemAula: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 14px',
    margin: '3px 0',
    borderRadius: '10px',
    cursor: 'pointer',
    transition: 'all 0.2s',
    border: '1px solid transparent',
  },
  itemAulaSelected: {
    backgroundColor: '#1A1A1A',
    borderColor: '#333',
  },
  itemAulaLeft: { 
    display: 'flex', 
    alignItems: 'center', 
    gap: '16px',
    flex: 1,
  },
  checkCircle: {
    width: '20px',
    height: '20px',
    borderRadius: '50%',
    border: '2px solid #444',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '12px',
    color: 'transparent',
    flexShrink: 0,
  },
  checkCircleActive: {
    backgroundColor: '#00C853',
    borderColor: '#00C853',
    color: '#FFF',
  },
  itemAulaInfo: { 
    display: 'flex', 
    flexDirection: 'column', 
    gap: '4px',
  },
  itemAulaTitulo: { 
    fontSize: '14px', 
    fontWeight: '500', 
    color: '#AAA',
    lineHeight: '1.4',
  },
  itemAulaTituloSelected: {
    color: '#FFF',
    fontWeight: '600',
  },
  itemAulaDuracao: { 
    fontSize: '12px', 
    color: '#666',
  },
  itemAulaRight: { 
    display: 'flex', 
    alignItems: 'center', 
  },
  moreButton: {
    backgroundColor: 'transparent',
    border: 'none',
    color: '#666',
    fontSize: '20px',
    cursor: 'pointer',
    padding: '4px',
  },
  anotacoesTextArea: {
    width: '100%',
    flex: 1,
    minHeight: '200px',
    backgroundColor: '#0F0F0F',
    border: '1px solid #333',
    borderRadius: '8px',
    color: '#DDD',
    padding: '15px',
    fontSize: '14px',
    fontFamily: 'inherit',
    lineHeight: '1.6',
    resize: 'none',
    outline: 'none',
    boxSizing: 'border-box'
  },
  // Novos Estilos para o Redesign
  selectionCardsContainer: {
    padding: '0 0 6px 0',
  },
  selectorCard: {
    margin: '6px 16px',
    padding: '10px 14px',
    backgroundColor: '#111',
    borderRadius: '10px',
    cursor: 'pointer',
    border: '1px solid #222',
    transition: 'all 0.2s',
    ":hover": {
      backgroundColor: '#1A1A1A',
      borderColor: '#333',
    }
  },
  selectorCardLabel: {
    fontSize: '10px',
    color: '#666',
    fontWeight: '700',
    marginBottom: '6px',
    letterSpacing: '1px',
  },
  selectorCardValue: {
    fontSize: '14px',
    color: '#FFF',
    fontWeight: '600',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  selectorCardArrow: {
    color: '#2196F3',
    fontSize: '18px',
  },
  progressContainer: {
    marginTop: '12px',
    height: '3px',
    backgroundColor: '#222',
    borderRadius: '2px',
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#2196F3',
    borderRadius: '2px',
  },
  scrollableList: {
    flex: 1,
    overflowY: 'auto',
  },
  listItem: {
    padding: '20px',
    borderBottom: '1px solid #111',
    cursor: 'pointer',
    transition: 'background-color 0.2s',
  },
  listItemHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '10px',
  },
  listItemName: {
    fontSize: '14px',
    fontWeight: '500',
    color: '#EEE',
    flex: 1,
    paddingRight: '15px',
  },
  listItemProgress: {
    fontSize: '12px',
    color: '#AAA',
    fontWeight: '500',
    whiteSpace: 'nowrap',
  }
};

export default AulaPage;