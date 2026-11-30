import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../services/supabase';
import AdminQuestoes from '../components/AdminQuestoes';
import { useAuth } from '../contexts/AuthContext';

function AdminPage() {
  const navigate = useNavigate();
  const { user: authUser, isAdmin: authIsAdmin, authLoading } = useAuth();
  const [isAdminBanco, setIsAdminBanco] = useState(null);
  const [activeMenu, setActiveMenu] = useState('categorias');
  const [userEmail, setUserEmail] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const styles = getStyles(isDarkMode);

  const renderIcon = (iconStr) => {
    if (typeof iconStr === 'string' && (iconStr.startsWith('http') || iconStr.startsWith('data:'))) {
      return <img src={iconStr} alt="logo" style={{width: '24px', height: '24px', borderRadius: '4px', objectFit: 'cover'}} />;
    }
    return <span style={{fontSize: '20px'}}>{iconStr || '📚'}</span>;
  };

  
  // ========== DADOS ========== 
  const [categorias, setCategorias] = useState([]);
  const [carreiras, setCarreiras] = useState([]);
  const [preparatorios, setPreparatorios] = useState([]);
  const [disciplinas, setDisciplinas] = useState([]);
  const [modulos, setModulos] = useState([]);
  const [aulas, setAulas] = useState([]);
  const [vinculos, setVinculos] = useState({});
  
  // ========== DADOS DE USUÁRIOS (NOVO) ==========
  const [usuarios, setUsuarios] = useState([]);
  const [buscaUsuario, setBuscaUsuario] = useState('');
  const [carregandoUsuarios, setCarregandoUsuarios] = useState(false);
  const [novosUsuariosBadge, setNovosUsuariosBadge] = useState(0);
  // Data manual temporária por usuário — evita salvar ao navegar pelo seletor de data
  const [datasManual, setDatasManual] = useState({});
  
  // ========== MÉTRICAS DE NEGÓCIO (NOVO) ==========
  const [metricasNegocio, setMetricasNegocio] = useState({
    usuariosPorPlano: { basico: 0, medio: 0, premium: 0 },
    topAlunos: [],
    rankingCursos: [],
    carregandoMetricas: false
  });
  
  // ========== CONTROLE DE EXPANSÃO ==========
  const [selectedPrepId, setSelectedPrepId] = useState(null);
  const [expandedPreparatorio, setExpandedPreparatorio] = useState(null);
  const [expandedDisciplina, setExpandedDisciplina] = useState(null);
  const [expandedModulo, setExpandedModulo] = useState(null);
  
  // ========== SELEÇÃO PARA VÍNCULO ==========
  const [selectedCarreira, setSelectedCarreira] = useState('');
  const [expandedPrepVinculo, setExpandedPrepVinculo] = useState(null);
  const [expandedDiscVinculo, setExpandedDiscVinculo] = useState(null);
  const [filtroDisciplinaVinculo, setFiltroDisciplinaVinculo] = useState('');
  const [buscaModuloVinculo, setBuscaModuloVinculo] = useState('');
  const [buscaPrepVinculo, setBuscaPrepVinculo] = useState('');
  const [filtroStatusVinculo, setFiltroStatusVinculo] = useState('todos'); // 'todos', 'vinculados', 'nao_vinculados'
  const [salvandoVinculoId, setSalvandoVinculoId] = useState(null); // prepId or 'todos'
  const [notificacaoVinculo, setNotificacaoVinculo] = useState(null); // { tipo: 'sucesso'|'erro', texto: '' }
  const [expandedModuloAulas, setExpandedModuloAulas] = useState({});
  const toggleModuloAulasExpand = (modId) => setExpandedModuloAulas(prev => ({ ...prev, [modId]: !prev[modId] }));

  useEffect(() => {
    if (notificacaoVinculo) {
      const t = setTimeout(() => setNotificacaoVinculo(null), 4000);
      return () => clearTimeout(t);
    }
  }, [notificacaoVinculo]);

  // Monitoramento em tempo real de sessões de usuários (Presence Global 'online-users')
  useEffect(() => {
    const ch = supabase.channel('online-users');

    const updatePresenceState = () => {
      const state = ch.presenceState();
      const porUsuario = {};

      Object.keys(state).forEach(k => {
        const presences = state[k] || [];
        presences.forEach(p => {
          if (p.userId) {
            if (!porUsuario[p.userId]) porUsuario[p.userId] = [];
            porUsuario[p.userId].push(p);
          }
        });
      });

      setSessoesAtivasPorUsuario(porUsuario);
    };

    ch.on('presence', { event: 'sync' }, updatePresenceState);
    ch.on('presence', { event: 'join' }, updatePresenceState);
    ch.on('presence', { event: 'leave' }, updatePresenceState);

    ch.subscribe();

    return () => {
      supabase.removeChannel(ch);
    };
  }, []);
  
  // ========== FORMULÁRIOS ==========
  const [novaCategoria, setNovaCategoria] = useState({ nome: '', icone: '', tipo_acesso: 'livre' });
  const [novaCarreira, setNovaCarreira] = useState({ nome: '', icone: '', capa: '', categoriaId: '' });
  const [novoPreparatorio, setNovoPreparatorio] = useState({ nome: '', logo: '', capa: '', cor: '#1a237e' });
  const [editandoPreparatorio, setEditandoPreparatorio] = useState(null);
  const [novaDisciplina, setNovaDisciplina] = useState({ nome: '', icone: '', preparatorioId: '' });
  const [novoModulo, setNovoModulo] = useState({ nome: '', disciplinaId: '' });
  const [novaAula, setNovaAula] = useState({ titulo: '', videoId: '', ordem: 1 });
  const [fetchingYoutube, setFetchingYoutube] = useState(false);
  const [nivelNovaAula, setNivelNovaAula] = useState('basico');
  const [editandoAula, setEditandoAula] = useState(null);
  const [dragAulaId, setDragAulaId] = useState(null);
  const [dragOverAulaId, setDragOverAulaId] = useState(null);
  const [editandoCarreira, setEditandoCarreira] = useState(null);
  const [draggedCarreira, setDraggedCarreira] = useState(null);
  const [filtroCategoriaCarreira, setFiltroCategoriaCarreira] = useState('todas');
  const [buscaCarreira, setBuscaCarreira] = useState('');
  const [draggedDisciplina, setDraggedDisciplina] = useState(null);
  const [draggedModulo, setDraggedModulo] = useState(null);
  const [editandoCategoria, setEditandoCategoria] = useState(null);
  const [editandoDisciplina, setEditandoDisciplina] = useState(null);
  const [editandoModulo, setEditandoModulo] = useState(null);
  const [modalMoverModulo, setModalMoverModulo] = useState(null); // { origemDiscId, origemPrepId, modulosSelecionados: [], destinoPrepId, destinoDiscId, movendo: false }

  // ========== DOCUMENTOS ==========
  const [documentos, setDocumentos] = useState([]);
  const [novoDocumento, setNovoDocumento] = useState({ titulo: '', descricao: '', categoria: 'Simulado', url: '', fonte: 'Avulso', disciplina: '' });
  const [editandoDocumento, setEditandoDocumento] = useState(null);

  // ========== CONFIGURAÇÃO DE ABAS ==========
  const [configAbas, setConfigAbas] = useState({
    documentos:          { ativo: true, plano: 'basico', label: '📄 Documentos' },
    evolucao:            { ativo: true, plano: 'basico', label: '📈 Evolução' },
    questoes:            { ativo: true, plano: 'basico', label: '📝 Questões' },
    desempenho_questoes: { ativo: true, plano: 'basico', label: '📊 Desempenho' },
  });
  const [novaAbaKey, setNovaAbaKey] = useState('');
  const [novaAbaLabel, setNovaAbaLabel] = useState('');
  const [novaAbaPlano, setNovaAbaPlano] = useState('basico');

  // ========== CONFIGURAÇÃO DE MÉTRICAS DE DESEMPENHO ==========
  const [configMetricas, setConfigMetricas] = useState([
    { id: 1, icone: '🔴', nome: 'Fora da Disputa', min: 0, max: 69.99, cor: '#FF4C4C' },
    { id: 2, icone: '🟡', nome: 'Em Formação Competitiva', min: 70, max: 79.99, cor: '#FFD700' },
    { id: 3, icone: '🟠', nome: 'Em Disputa Direta', min: 80, max: 86.99, cor: '#FFA500' },
    { id: 4, icone: '🟢', nome: 'Dentro das Vagas', min: 87, max: 92.99, cor: '#00FF00' },
    { id: 5, icone: '🟣', nome: 'Topo do Ranking', min: 93, max: 100, cor: '#8A2BE2' }
  ]);

  // ========== CONTROLE DE ACESSO DE USUÁRIOS ==========
  const [usuarioEditandoAcesso, setUsuarioEditandoAcesso] = useState(null); // {id, email, preparatorios_liberados: []}
  const [buscaPrepAcesso, setBuscaPrepAcesso] = useState('');
  const [carreiraAcessoId, setCarreiraAcessoId] = useState('');
  const [abaModalAcesso, setAbaModalAcesso] = useState('combo'); // 'combo' | 'individual'
  const [carreirasSelecionadasCombo, setCarreirasSelecionadasCombo] = useState([]);

  // ========== CONTROLE DE SESSÕES SIMULTÂNEAS (MULTIPLOS ACESSOS) ==========
  const [sessoesAtivasPorUsuario, setSessoesAtivasPorUsuario] = useState({});
  const [regraSessaoGlobal, setRegraSessaoGlobal] = useState(() => {
    return localStorage.getItem('papirando_sessao_regra') || 'limite_2';
  });

  // ========== FUNÇÕES DE USUÁRIOS ==========
  const buscarUsuarios = async () => {
    setCarregandoUsuarios(true);
    console.log("[Admin] Buscando usuários...");
    
    const { data, error } = await supabase
      .from('profiles')
      .select('id, email, nome, display_name, created_at, plano, plano_anterior, data_expiracao, preparatorios_liberados, abas_liberadas, is_admin') 
      .order('created_at', { ascending: false });
    
    if (error) {
      console.error("[Admin] Erro ao buscar usuários:", error);
      alert("Erro ao carregar usuários: " + error.message);
      setUsuarios([]);
    } else {
      console.log("[Admin] Usuários carregados:", data?.length);
      
      const now = new Date();
      const processedData = data?.map(u => {
        if (u.data_expiracao && new Date(u.data_expiracao) < now) {
          // Reverte sempre para 'basico' quando a validade temporária expirar
          supabase.from('profiles').update({ plano: 'basico', data_expiracao: null, plano_anterior: null }).eq('id', u.id).then(()=>console.log(`[Admin] Usuário ${u.email} expirado e revertido para basico`));
          return { ...u, plano: 'basico', data_expiracao: null, plano_anterior: null };
        }
        return u;
      }) || [];

      setUsuarios(processedData);
    }
    setCarregandoUsuarios(false);
  };

  const carregarMetricasNegocio = async () => {
    setMetricasNegocio(prev => ({ ...prev, carregandoMetricas: true }));
    try {
      console.log("[Admin] Buscando métricas de negócios...");
      // 1. Carrega todos os perfis do Supabase
      const { data: perfis, error: perfisErr } = await supabase.from('profiles').select('id, email, nome, plano');
      if (perfisErr) throw perfisErr;

      // 2. Agrupa assinantes por planos
      const planos = { basico: 0, medio: 0, premium: 0 };
      perfis.forEach(p => {
        const pl = String(p.plano || 'basico').toLowerCase();
        if (pl === 'premium' || pl === 'vip') planos.premium++;
        else if (pl === 'medio' || pl === 'intermediario') planos.medio++;
        else planos.basico++;
      });

      // 3. Carrega todo o progresso de estudos
      const { data: progressos, error: progErr } = await supabase.from('progresso').select('user_id, aula_id, tempo_assistido, concluida');
      if (progErr) throw progErr;

      // 4. Calcula Top Alunos (Engajamento por aulas estudadas/concluídas)
      const alunosMap = {};
      progressos.forEach(p => {
        const uid = p.user_id;
        if (!uid) return;
        if (!alunosMap[uid]) {
          const perfil = perfis.find(perf => perf.id === uid);
          alunosMap[uid] = {
            nome: perfil?.nome || perfil?.email || 'Estudante Anônimo',
            email: perfil?.email || 'sem-email@plataforma.com.br',
            plano: perfil?.plano || 'basico',
            totalAulas: 0,
            concluidas: 0,
            tempoSegundos: 0
          };
        }
        alunosMap[uid].totalAulas++;
        if (p.concluida) alunosMap[uid].concluidas++;
        alunosMap[uid].tempoSegundos += (p.tempo_assistido || 0);
      });

      const topAlunos = Object.values(alunosMap)
        .sort((a, b) => b.concluidas - a.concluidas)
        .slice(0, 5);

      // 5. Ranking de Cursos
      const rankingMap = {};
      progressos.forEach(p => {
        const aula = aulas.find(a => a.id === p.aula_id);
        if (!aula) return;
        const modulo = modulos.find(m => m.id === (aula.moduloId || aula.modulo_id));
        if (!modulo) return;
        const disciplina = disciplinas.find(d => d.id === (modulo.disciplinaId || modulo.disciplina_id));
        if (!disciplina) return;
        const prepId = disciplina.preparatorioId || disciplina.preparatorio_id;
        const prep = preparatorios.find(pr => pr.id === prepId);
        if (!prep) return;

        if (!rankingMap[prepId]) {
          rankingMap[prepId] = {
            nome: prep.nome,
            capa: prep.capa,
            acessos: 0,
            horasTotais: 0
          };
        }
        rankingMap[prepId].acessos++;
        rankingMap[prepId].horasTotais += ((p.tempo_assistido || 0) / 3600);
      });

      const rankingCursos = Object.values(rankingMap)
        .sort((a, b) => b.acessos - a.acessos)
        .slice(0, 5);

      setMetricasNegocio({
        usuariosPorPlano: planos,
        topAlunos,
        rankingCursos,
        carregandoMetricas: false
      });
    } catch (err) {
      console.error("Erro ao carregar métricas de negócios:", err);
      setMetricasNegocio(prev => ({ ...prev, carregandoMetricas: false }));
    }
  };

  const notificarUsuarioEmTempoReal = (userId, email, novoPlano) => {
    try {
      const ch = supabase.channel('global-user-sync', {
        config: { broadcast: { ack: false } }
      });
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          ch.send({
            type: 'broadcast',
            event: 'sync-user',
            payload: {
              userId: userId ? String(userId) : null,
              email: email ? String(email).toLowerCase() : null,
              novoPlano,
              timestamp: Date.now()
            }
          });
        }
      });
    } catch (e) {
      console.warn('Erro ao disparar broadcast:', e);
    }
  };

  const atualizarPlano = async (userId, novoPlano) => {
    console.log(`[Admin] Tentando atualizar plano de ${userId} para ${novoPlano}...`);
    
    // Atualização otimista (na interface primeiro)
    const usuarioAtual = usuarios.find(u => u.id === userId);
    
    const backupUsuarios = [...usuarios];
    
    // Se o usuário tem validade futura e está mudando para premium ou médio, mantemos a validade.
    // Se está sendo rebaixado para básico, limpa a expiração.
    let dataExpiracaoFinal = null;
    if (novoPlano !== 'basico' && usuarioAtual?.data_expiracao) {
      const expDate = new Date(usuarioAtual.data_expiracao);
      if (expDate > new Date()) {
        dataExpiracaoFinal = usuarioAtual.data_expiracao;
      }
    }

    setUsuarios(prev => prev.map(u => u.id === userId ? { 
      ...u, 
      plano: novoPlano, 
      data_expiracao: novoPlano === 'basico' ? null : dataExpiracaoFinal, 
      plano_anterior: novoPlano === 'basico' ? null : ((usuarioAtual && usuarioAtual.plano !== novoPlano) ? usuarioAtual.plano : u.plano_anterior) 
    } : u));

    const updates = { 
      plano: novoPlano,
      data_expiracao: novoPlano === 'basico' ? null : dataExpiracaoFinal,
      preparatorios_liberados: novoPlano === 'premium' ? [] : (usuarioAtual?.preparatorios_liberados || []),
      plano_anterior: novoPlano === 'basico' ? null : ((usuarioAtual && usuarioAtual.plano !== novoPlano) ? usuarioAtual.plano : usuarioAtual?.plano_anterior)
    };

    const { error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', userId);
    
    if (!error) {
      console.log(`[Admin] Plano de ${userId} atualizado com sucesso!`);
      notificarUsuarioEmTempoReal(userId, usuarioAtual?.email, novoPlano);
      setTimeout(() => {
        alert(`✅ Plano alterado para ${novoPlano.toUpperCase()}!`);
      }, 100);
    } else {
      console.error("[Admin] Erro ao atualizar plano no Supabase:", error);
      setUsuarios(backupUsuarios); // Reverte em caso de erro
      alert('❌ Erro ao atualizar plano: ' + error.message);
    }
  };

  const excluirUsuario = async (userId, email) => {
    if (!window.confirm(`Tem certeza que deseja excluir o usuário ${email}? Esta ação não pode ser desfeita.`)) return;
    // Remove o perfil (a conta de auth requer admin API, mas removemos o perfil)
    const { error } = await supabase.from('profiles').delete().eq('id', userId);
    if (!error) {
      setUsuarios(prev => prev.filter(u => u.id !== userId));
      alert('✅ Usuário removido com sucesso!');
    } else {
      alert('❌ Erro ao excluir: ' + error.message);
    }
  };

  const toggleAdmin = async (userId, email, isAdminAtual) => {
    const novoStatus = !isAdminAtual;
    const acao = novoStatus ? 'tornar ADMIN' : 'remover como Admin';
    if (!window.confirm(`Tem certeza que deseja ${acao} o usuário ${email}?`)) return;

    const { error } = await supabase
      .from('profiles')
      .update({ is_admin: novoStatus })
      .eq('id', userId);

    if (!error) {
      setUsuarios(prev => prev.map(u => u.id === userId ? { ...u, is_admin: novoStatus } : u));
      // Notifica o usuário para recarregar o perfil em tempo real
      notificarUsuarioEmTempoReal(userId, email, null);
      alert(novoStatus ? `✅ ${email} agora é Admin!` : `✅ Acesso Admin removido de ${email}.`);
    } else {
      alert('❌ Erro ao atualizar: ' + error.message);
    }
  };

  const atualizarExpiracao = async (userId, tempo, unidade = 'dias') => {
    let dataFinal = null;
    if (tempo !== null) {
      const d = new Date();
      if (unidade === 'minutos') {
        d.setMinutes(d.getMinutes() + tempo);
      } else {
        d.setDate(d.getDate() + tempo);
      }
      dataFinal = d.toISOString();
    }
    
    const usuarioAtual = usuarios.find(u => u.id === userId);
    const updates = { data_expiracao: dataFinal };
    
    // REGRA DE CONVERSÃO AUTOMÁTICA:
    // Se o usuário está no plano 'basico' (ou indefinido) e o admin está concedendo tempo de acesso
    // (+30m teste, +1d, +7d, +30d, etc.) OU vitalício, ele é promovido para PREMIUM!
    if (tempo !== null) {
      if (!usuarioAtual || usuarioAtual.plano === 'basico') {
        updates.plano_anterior = 'basico';
        updates.plano = 'premium';
      }
    } else {
      // Vitalício
      if (!usuarioAtual || usuarioAtual.plano === 'basico') {
        updates.plano = 'premium';
      }
    }
    
    const backupUsuarios = [...usuarios];
    setUsuarios(prev => prev.map(u => u.id === userId ? { ...u, ...updates } : u));
    
    const { error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', userId);
      
    if (!error) {
      notificarUsuarioEmTempoReal(userId, usuarioAtual?.email, updates.plano || usuarioAtual?.plano);
      const msg = dataFinal 
        ? `${unidade === 'minutos' ? 'Teste de 30 minutos liberado' : 'Validade concedida'} até: ${new Date(dataFinal).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} (${new Date(dataFinal).toLocaleDateString('pt-BR')})` 
        : 'Acesso Vitalício!';
      setTimeout(() => {
        alert(`✅ Sucesso! ${msg}`);
      }, 100);
    } else {
      setUsuarios(backupUsuarios);
      alert('❌ Erro ao atualizar: ' + error.message);
    }
  };

  // ========== ABAS LIBERADAS INDIVIDUALMENTE POR USUÁRIO ==========
  // Derivado dinamicamente do configAbas — qualquer nova aba criada aparece automaticamente aqui
  const ABAS_DISPONIVEIS = Object.entries(configAbas)
    .filter(([, cfg]) => cfg.ativo !== false) // inclui abas ativas (ou sem definição)
    .map(([key, cfg]) => ({ key, label: cfg.label || key }));

  const atualizarAbasLiberadas = async (userId, novasAbas) => {
    const backup = [...usuarios];
    setUsuarios(prev => prev.map(u => u.id === userId ? { ...u, abas_liberadas: novasAbas } : u));
    const { error } = await supabase.from('profiles').update({ abas_liberadas: novasAbas }).eq('id', userId);
    if (error) {
      setUsuarios(backup);
      alert('❌ Erro ao salvar abas: ' + error.message);
    }
  };

  const toggleAbaUsuario = (userId, abaKey) => {
    const usuario = usuarios.find(u => u.id === userId);
    if (!usuario) return;
    let atuais = Array.isArray(usuario.abas_liberadas) ? [...usuario.abas_liberadas] : [];
    if (atuais.includes(abaKey)) {
      atuais = atuais.filter(a => a !== abaKey);
    } else {
      atuais.push(abaKey);
    }
    atualizarAbasLiberadas(userId, atuais);
  };

  const abrirGerenciarAcesso = (usuario) => {
    let liberados = usuario.preparatorios_liberados || [];
    if (typeof liberados === 'string') {
      try { liberados = JSON.parse(liberados); } catch (e) { liberados = []; }
    }
    if (!Array.isArray(liberados)) liberados = [];
    setBuscaPrepAcesso('');
    if (!carreiraAcessoId && carreiras.length > 0) {
      setCarreiraAcessoId(carreiras[0].id);
    }
    const carreirasComAcesso = Array.from(new Set(liberados.map(k => k.split(':')[0]).filter(id => id && id !== '*')));
    setCarreirasSelecionadasCombo(carreirasComAcesso.length > 0 ? carreirasComAcesso : (carreiras.length > 0 ? [carreiras[0].id] : []));
    setAbaModalAcesso('combo');
    setUsuarioEditandoAcesso({
      ...usuario,
      preparatorios_liberados: liberados
    });
  };

  // Alterna o acesso de um preparatório ESPECÍFICO para uma Carreira/Concurso (ex: PMPE)
  const toggleAcessoCarreiraPrep = (carreiraId, prepId) => {
    if (!carreiraId || !prepId) return;
    const chaveAcesso = `${carreiraId}:${prepId}`;
    setUsuarioEditandoAcesso(prev => {
      const atual = prev.preparatorios_liberados || [];
      const isLiberado = atual.includes(chaveAcesso);
      let novo = isLiberado
        ? atual.filter(k => k !== chaveAcesso)
        : [...atual, chaveAcesso];
      return { ...prev, preparatorios_liberados: novo };
    });
  };

  // Remove qualquer chave de acesso (usado no chip do resumo)
  const removerAcessoChave = (chave) => {
    setUsuarioEditandoAcesso(prev => ({
      ...prev,
      preparatorios_liberados: (prev.preparatorios_liberados || []).filter(k => k !== chave)
    }));
  };

  // Liberar todos os preparatórios vinculados a esta carreira específica
  const liberarTodosPrepsDoConcurso = (carreiraId) => {
    if (!carreiraId) return;
    const prepsDestaCarreira = preparatorios.filter(p => isPrepVinculado(carreiraId, p.id));
    const lista = prepsDestaCarreira.length > 0 ? prepsDestaCarreira : preparatorios;
    const novasChaves = lista.map(p => `${carreiraId}:${p.id}`);
    
    setUsuarioEditandoAcesso(prev => {
      const atual = prev.preparatorios_liberados || [];
      const unicos = Array.from(new Set([...atual, ...novasChaves]));
      return { ...prev, preparatorios_liberados: unicos };
    });
  };

  // Bloquear todos os preparatórios desta carreira específica
  const bloquearTodosPrepsDoConcurso = (carreiraId) => {
    if (!carreiraId) return;
    setUsuarioEditandoAcesso(prev => ({
      ...prev,
      preparatorios_liberados: (prev.preparatorios_liberados || []).filter(k => !k.startsWith(`${carreiraId}:`))
    }));
  };

  // Alternar carreira na seleção múltipla do combo
  const toggleCarreiraNoCombo = (cId) => {
    setCarreirasSelecionadasCombo(prev => 
      prev.includes(cId) ? prev.filter(id => id !== cId) : [...prev, cId]
    );
  };

  // Marcar todos os concursos no combo
  const selecionarTodasCarreirasCombo = () => {
    setCarreirasSelecionadasCombo(carreiras.map(c => c.id));
  };

  // Limpar seleção de concursos do combo
  const limparCarreirasCombo = () => {
    setCarreirasSelecionadasCombo([]);
  };

  // Liberar preparatório para TODOS os concursos marcados no combo
  const liberarPrepParaCombo = (prepId) => {
    if (!carreirasSelecionadasCombo.length) {
      alert('Selecione ao menos um concurso para aplicar o combo!');
      return;
    }
    const novasChaves = carreirasSelecionadasCombo.map(cId => `${cId}:${prepId}`);
    setUsuarioEditandoAcesso(prev => {
      const atual = prev.preparatorios_liberados || [];
      const unicos = Array.from(new Set([...atual, ...novasChaves]));
      return { ...prev, preparatorios_liberados: unicos };
    });
  };

  // Bloquear preparatório de TODOS os concursos marcados no combo
  const bloquearPrepDoCombo = (prepId) => {
    if (!carreirasSelecionadasCombo.length) return;
    const chavesParaRemover = new Set(carreirasSelecionadasCombo.map(cId => `${cId}:${prepId}`));
    setUsuarioEditandoAcesso(prev => ({
      ...prev,
      preparatorios_liberados: (prev.preparatorios_liberados || []).filter(k => !chavesParaRemover.has(k))
    }));
  };

  // Liberar TODOS os preparatórios para TODOS os concursos marcados no combo
  const liberarTudoParaCombo = () => {
    if (!carreirasSelecionadasCombo.length) {
      alert('Selecione ao menos um concurso para aplicar o combo!');
      return;
    }
    const novasChaves = [];
    carreirasSelecionadasCombo.forEach(cId => {
      preparatorios.forEach(p => {
        novasChaves.push(`${cId}:${p.id}`);
      });
    });
    setUsuarioEditandoAcesso(prev => {
      const atual = prev.preparatorios_liberados || [];
      const unicos = Array.from(new Set([...atual, ...novasChaves]));
      return { ...prev, preparatorios_liberados: unicos };
    });
  };

  // Bloquear TODOS os preparatórios dos concursos marcados no combo
  const bloquearTudoDoCombo = () => {
    if (!carreirasSelecionadasCombo.length) return;
    const setCarreiras = new Set(carreirasSelecionadasCombo);
    setUsuarioEditandoAcesso(prev => ({
      ...prev,
      preparatorios_liberados: (prev.preparatorios_liberados || []).filter(k => {
        const [cId] = k.split(':');
        return !setCarreiras.has(cId);
      })
    }));
  };

  const salvarAcessoUsuario = async () => {
    const liberados = usuarioEditandoAcesso.preparatorios_liberados || [];
    // Se o usuário tem cursos liberados e estava no plano 'basico', promove automaticamente para 'medio'
    let novoPlano = usuarioEditandoAcesso.plano;
    if (liberados.length > 0 && (!novoPlano || novoPlano === 'basico')) {
      novoPlano = 'medio';
    } else if (liberados.length === 0 && novoPlano === 'medio') {
      novoPlano = 'basico';
    }

    const updates = { 
      preparatorios_liberados: liberados,
      plano: novoPlano
    };

    const { error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', usuarioEditandoAcesso.id);

    if (!error) {
      notificarUsuarioEmTempoReal(usuarioEditandoAcesso.id, usuarioEditandoAcesso.email, novoPlano);
      setUsuarios(prev => prev.map(u => u.id === usuarioEditandoAcesso.id ? { ...u, ...updates } : u));
      setUsuarioEditandoAcesso(null);
      setNotificacaoVinculo({
        tipo: 'sucesso',
        texto: `✅ Acessos de ${usuarioEditandoAcesso.email} salvos com sucesso!`
      });
    } else {
      alert('❌ Erro ao salvar acesso: ' + error.message);
    }
  };

  // Carregar quando abrir a aba
  useEffect(() => {
    if (activeMenu === 'usuarios' || activeMenu === 'sessoes') {
      buscarUsuarios();
    } else if (activeMenu === 'metricas') {
      carregarMetricasNegocio();
    }
  }, [activeMenu]);

  // ========== AUTENTICAÇÃO E PROTEÇÃO DE ACESSO ==========
  useEffect(() => {
    async function checkAuth() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          setUserEmail(null);
          setIsAdminBanco(false);
          setAuthChecked(true);
          return;
        }

        const email = user.email || '';
        setUserEmail(email);

        const emailLower = email.toLowerCase();
        if (emailLower === 'rodrigoalmeidja@gmail.com' || emailLower.includes('rodrigoalmeidja')) {
          setIsAdminBanco(true);
          setAuthChecked(true);
          return;
        }

        const { data: profile, error } = await supabase
          .from('profiles')
          .select('is_admin')
          .eq('id', user.id)
          .maybeSingle();

        if (error) {
          console.warn('[AdminPage] Erro ao checar perfil admin:', error);
        }

        setIsAdminBanco(!!profile?.is_admin);
      } catch (err) {
        console.error('[AdminPage] Erro ao verificar autenticação:', err);
        setIsAdminBanco(false);
      } finally {
        setAuthChecked(true);
      }
    }
    checkAuth();
  }, []);

  // ========== CARREGAR DADOS (SUPABASE) EM PARALELO ========== 
  useEffect(() => {
    async function carregarDados() {
      console.log("[Admin] Carregando dados do sistema...");
      const startTime = Date.now();
      
      try {
        // Função auxiliar: busca TODAS as linhas de uma tabela contornando o limite de 1000 rows
        const fetchAll = async (table, query = '*', orderBy = null) => {
          const PAGE = 1000;
          let allRows = [];
          let from = 0;
          let done = false;
          while (!done) {
            let req = supabase.from(table).select(query).range(from, from + PAGE - 1);
            if (orderBy) req = req.order(orderBy, { ascending: true });
            const { data, error } = await req;
            if (error) throw new Error(`${table}: ${error.message}`);
            allRows = allRows.concat(data || []);
            if (!data || data.length < PAGE) done = true;
            else from += PAGE;
          }
          return allRows;
        };

        const [cat, carr, prep, disc, mods, aulasData, vData, docsData] = await Promise.all([
          fetchAll('categorias'),
          fetchAll('carreiras'),
          fetchAll('preparatorios'),
          fetchAll('disciplinas'),
          fetchAll('modulos'),
          fetchAll('aulas'),           // ← paginado: carrega TODAS as aulas, sem limite de 1000
          fetchAll('vinculos'),
          supabase.from('documentos').select('*').order('created_at', { ascending: false }).then(r => r.data || [])
        ]);

        setCategorias(cat || []);
        setCarreiras(carr || []);
        setPreparatorios(prep || []);
        setDisciplinas((disc || []).map(d => ({ ...d, preparatorioId: d.preparatorioId || d.preparatorio_id })));
        setModulos((mods || []).map(m => ({ ...m, disciplinaId: m.disciplinaId || m.disciplina_id })));
        setAulas((aulasData || []).map(a => ({ ...a, moduloId: a.moduloId || a.modulo_id, videoId: a.videoId || a.video_id })));
        setDocumentos(docsData || []);

        if (cat) {
          const sysConfig = cat.find(c => c.id === 'sys_config_abas');
          if (sysConfig && sysConfig.nome) {
            try {
              const parsed = JSON.parse(sysConfig.nome);
              // Labels padrão como fallback para abas antigas salvas sem label
              const labelsDefault = {
                documentos:          '📄 Documentos',
                evolucao:            '📈 Evolução',
                questoes:            '📝 Questões',
                desempenho_questoes: '📊 Desempenho',
              };
              const merged = Object.fromEntries(
                Object.entries(parsed).map(([key, cfg]) => [
                  key,
                  { ...cfg, label: cfg.label || labelsDefault[key] || key }
                ])
              );
              setConfigAbas(merged);
            } catch(e) {}
          }
          const sysConfigMetricas = cat.find(c => c.id === 'sys_config_metricas');
          if (sysConfigMetricas && sysConfigMetricas.nome) {
            try {
               setConfigMetricas(JSON.parse(sysConfigMetricas.nome));
            } catch(e) {}
          }
        }

        if (vData) {
          const obj = {};
          // 1. Processar legado primeiro
          const legado = vData.find(row => row.data);
          if (legado && legado.data) {
            Object.assign(obj, legado.data);
          }
          // 2. Processar linhas individuais modernas por cima
          vData.forEach(row => {
            if (!row.data && row.carreira_id && row.preparatorio_id) {
              if (!obj[row.carreira_id]) obj[row.carreira_id] = {};
              if (!obj[row.carreira_id][row.preparatorio_id]) obj[row.carreira_id][row.preparatorio_id] = { modulos: {} };
              if (row.modulo_id) {
                if (!obj[row.carreira_id][row.preparatorio_id].modulos[row.modulo_id]) {
                  obj[row.carreira_id][row.preparatorio_id].modulos[row.modulo_id] = { aulas: {} };
                }
                if (row.aula_id) obj[row.carreira_id][row.preparatorio_id].modulos[row.modulo_id].aulas[row.aula_id] = true;
              }
            }
          });
          setVinculos(obj);
        }

        console.log(`[Admin] Dados carregados em ${Date.now() - startTime}ms`);
      } catch (err) {
        console.error("[Admin] Erro crítico ao carregar dados:", err);
      }
    }
    carregarDados();
  }, []);

  const salvarTudo = async () => {
    try {
      // Salva todos os dados nas tabelas do Supabase com tratamento de erro passo-a-passo
      const resCat = await supabase.from('categorias').upsert(categorias);
      if (resCat.error) throw new Error(`Categorias: ${resCat.error.message}`);
      
      // Mapeia carreiras incluindo a coluna ordem
      const resCar = await supabase.from('carreiras').upsert(carreiras.map(c => ({
        id: c.id,
        nome: c.nome,
        icone: c.icone,
        capa: c.capa,
        categoriaId: c.categoriaId || c.categoria_id,
        ordem: c.ordem || null
      })));
      if (resCar.error) throw new Error(`Carreiras: ${resCar.error.message}`);
      
      const resPrep = await supabase.from('preparatorios').upsert(preparatorios);
      if (resPrep.error) throw new Error(`Preparatórios: ${resPrep.error.message}`);
      
      const resDisc = await supabase.from('disciplinas').upsert(disciplinas.map(d => ({
        id: d.id,
        nome: d.nome,
        icone: d.icone,
        preparatorio_id: d.preparatorioId || d.preparatorio_id,
        ordem: d.ordem || null
      })));
      if (resDisc.error) throw new Error(`Disciplinas: ${resDisc.error.message}`);
      
      const resMods = await supabase.from('modulos').upsert(modulos.map(m => ({
        id: m.id,
        nome: m.nome,
        disciplina_id: m.disciplinaId || m.disciplina_id,
        ordem: m.ordem || null
      })));
      if (resMods.error) throw new Error(`Módulos: ${resMods.error.message}`);
      
      const resAulas = await supabase.from('aulas').upsert(aulas.map(a => ({
        id: a.id,
        titulo: a.titulo,
        duracao: a.duracao,
        video_id: a.videoId || a.video_id,
        modulo_id: a.moduloId || a.modulo_id,
        pdf_url: a.pdf_url || null,
        nivel: a.nivel || 'basico',
        ordem: a.ordem || 0
      })));
      if (resAulas.error) throw new Error(`Aulas: ${resAulas.error.message}`);
      
      alert('✅ Dados salvos com sucesso! (Os vínculos são atualizados automaticamente ao clicar)');
    } catch (err) {
      console.error("Erro ao salvar tudo:", err);
      alert(`❌ Erro ao salvar dados: ${err.message}`);
    }
  };

  const limparEmojisGeral = async (prepId) => {
    if (!window.confirm('Deseja remover automaticamente os emojis do início do nome de todas as disciplinas e módulos deste curso?')) return;
    
    const emojiRegex = /^\p{Emoji_Presentation}\s*|^\p{Emoji}\s*/u;
    
    const discParaLimpar = disciplinas.filter(d => (d.preparatorioId || d.preparatorio_id) === prepId);
    let alterados = 0;

    for (const disc of discParaLimpar) {
      let novoNome = disc.nome.replace(emojiRegex, '').trim();
      let novoIcone = disc.icone?.replace(emojiRegex, '').trim() || '';
      
      if (novoNome !== disc.nome || novoIcone !== disc.icone) {
        await supabase.from('disciplinas').update({ nome: novoNome, icone: novoIcone }).eq('id', disc.id);
        alterados++;
      }

      const modsDaDisc = modulos.filter(m => (m.disciplinaId || m.disciplina_id) === disc.id);
      for (const mod of modsDaDisc) {
        let novoNomeMod = mod.nome.replace(emojiRegex, '').trim();
        if (novoNomeMod !== mod.nome) {
          await supabase.from('modulos').update({ nome: novoNomeMod }).eq('id', mod.id);
          alterados++;
        }
      }
    }

    if (alterados > 0) {
      alert(`✅ Limpeza concluída! ${alterados} itens foram atualizados. Recarregando dados...`);
      window.location.reload();
    } else {
      alert('Nenhum emoji detectado para remoção.');
    }
  };

  const seedDadosPadrao = async () => {
    if (!window.confirm('Isso vai gravar/atualizar categorias e carreiras padrão diretamente no Supabase. Deseja continuar?')) return;

    const categoriasPadrao = [
      { id: 'policiais', nome: 'Carreiras Policiais', icone: '👮', tipo_acesso: 'livre' },
      { id: 'fiscais', nome: 'Área Fiscal', icone: '💰', tipo_acesso: 'livre' },
      { id: 'tribunais', nome: 'Tribunais', icone: '⚖️', tipo_acesso: 'livre' },
    ];

    const carreirasPadrao = [
      { id: 'pf', nome: 'Polícia Federal', icone: '🔫', capa: 'https://concursos.adv.br/wp-content/uploads/2022/05/Concurso-Agente-da-Policia-Federal.jpeg', categoria_id: 'policiais' },
      { id: 'prf', nome: 'Polícia Rodoviária Federal', icone: '🚔', capa: 'https://www.gov.br/prf/pt-br/noticias/estaduais/piaui/anteriores/abril-2022/prf-divulga-balanco-final-da-operacao-semana-santa-no-piaui/whatsapp-image-2021-11-02-at-17-17-11.jpeg/@@images/84916131-eb33-481e-b737-3924fbce52a8.jpeg', categoria_id: 'policiais' },
      { id: 'pc', nome: 'Polícia Civil', icone: '🕵️', capa: 'https://blogs.correiobraziliense.com.br/cbpoder/wp-content/uploads/sites/5/2024/07/Reprodu%C3%A7%C3%A3o-PCDF-.jpg', categoria_id: 'policiais' },
      { id: 'pm', nome: 'Polícia Militar', icone: '👮‍♂️', capa: 'https://scontent.frec38-1.fna.fbcdn.net/v/t1.6435-9/183442705_4145240842165162_4708866907158417749_n.jpg', categoria_id: 'policiais' },
      { id: 'bombeiros', nome: 'Corpo de Bombeiros Militar', icone: '🚒', capa: 'https://i.pinimg.com/1200x/85/a6/6c/85a66c7c0d717b1629dfc314673e6e87.jpg', categoria_id: 'policiais' },
      { id: 'policia_penal', nome: 'Polícia Penal', icone: '🔒', capa: 'https://agencia.ac.gov.br/wp-content/uploads/2024/10/42.jpg', categoria_id: 'policiais' },
      { id: 'gm', nome: 'Guarda Municipal', icone: '🏛️', capa: 'https://boavista.rr.gov.br/storage/Noticias/2023/ABRIL/gcm.jpg', categoria_id: 'policiais' },
      { id: 'receita_federal', nome: 'Receita Federal', icone: '💰', capa: 'https://via.placeholder.com/300x450?text=RFB', categoria_id: 'fiscais' },
      { id: 'sefaz', nome: 'SEFAZ', icone: '💰', capa: 'https://via.placeholder.com/300x450?text=SEFAZ', categoria_id: 'fiscais' },
      { id: 'tj_sp', nome: 'TJ SP', icone: '⚖️', capa: 'https://via.placeholder.com/300x450?text=TJSP', categoria_id: 'tribunais' },
      { id: 'trt', nome: 'TRT', icone: '⚖️', capa: 'https://via.placeholder.com/300x450?text=TRT', categoria_id: 'tribunais' },
      { id: 'stf', nome: 'STF', icone: '⚖️', capa: 'https://via.placeholder.com/300x450?text=STF', categoria_id: 'tribunais' },
    ];

    try {
      const { error: catErr } = await supabase.from('categorias').upsert(categoriasPadrao);
      if (catErr) throw catErr;

      const { error: carErr } = await supabase.from('carreiras').upsert(carreirasPadrao);
      if (carErr) throw carErr;

      setCategorias(categoriasPadrao);
      setCarreiras(carreirasPadrao.map((c) => ({ ...c, categoriaId: c.categoria_id })));

      alert('✅ Dados padrão gravados no Supabase!');
      window.location.reload();
    } catch (err) {
      console.error('[Admin] Erro ao gravar dados padrão:', err);
      alert(`❌ Erro: ${err.message}`);
    }
  };


  // ========== HELPER: Gera IDs seguros para URLs ========== 
  // Remove acentos, barras, parênteses e outros caracteres especiais que quebram URLs
  const slugify = (str) =>
    str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // remove diacríticos (acentos)
      .replace(/[^a-z0-9\s_]/g, '')    // remove / ( ) e qualquer char especial
      .trim()
      .replace(/\s+/g, '_');           // espaços → underscores

  // ========== CRUD CATEGORIAS (SUPABASE) ========== 
  const addCategoria = async () => {
    if (!novaCategoria.nome) return alert('Digite o nome da categoria');
    const id = slugify(novaCategoria.nome);
    const nova = { id, nome: novaCategoria.nome, icone: novaCategoria.icone || '', tipo_acesso: novaCategoria.tipo_acesso || 'livre' };
    const { error } = await supabase.from('categorias').upsert([nova]);
    if (!error) {
      const updated = [...categorias, nova];
      setCategorias(updated);
      try {
        localStorage.setItem('papirando_cats_cache', JSON.stringify(updated));
        sessionStorage.setItem('papirando_cats', JSON.stringify(updated));
      } catch (e) {}
      setNovaCategoria({ nome: '', icone: '', tipo_acesso: 'livre' });
    } else {
      alert('Erro ao adicionar categoria: ' + error.message);
    }
  };

  const removeCategoria = async (id) => {
    if (!window.confirm('Tem certeza que deseja excluir esta categoria?')) return;
    const { error } = await supabase.from('categorias').delete().eq('id', id);
    if (!error) {
      const updated = categorias.filter(c => c.id !== id);
      setCategorias(updated);
      try {
        localStorage.setItem('papirando_cats_cache', JSON.stringify(updated));
        sessionStorage.setItem('papirando_cats', JSON.stringify(updated));
      } catch (e) {}
    } else {
      alert('Erro ao remover categoria: ' + error.message);
    }
  };

  const saveEditCategoria = async () => {
    if (!editandoCategoria.nome) return alert('Preencha o nome');
    const { error } = await supabase.from('categorias').upsert([editandoCategoria]);
    if (!error) {
      const updated = categorias.map(c => c.id === editandoCategoria.id ? editandoCategoria : c);
      setCategorias(updated);
      try {
        localStorage.setItem('papirando_cats_cache', JSON.stringify(updated));
        sessionStorage.setItem('papirando_cats', JSON.stringify(updated));
      } catch (e) {}
      setEditandoCategoria(null);
    } else {
      alert('Erro ao editar categoria: ' + error.message);
    }
  };

  const cancelEditCategoria = () => {
    setEditandoCategoria(null);
  };


  // ========== CRUD CARREIRAS (SUPABASE) ========== 
  const addCarreira = async () => {
    if (!novaCarreira.nome || !novaCarreira.categoriaId) return alert('Preencha todos os campos');
    const id = slugify(novaCarreira.nome);
    const nova = {
      id,
      nome: novaCarreira.nome,
      icone: novaCarreira.icone || '',
      capa: novaCarreira.capa || '',
      categoriaId: novaCarreira.categoriaId
    };
    const { error } = await supabase.from('carreiras').upsert([nova]);
    if (!error) {
      const updated = [...carreiras, nova];
      setCarreiras(updated);
      try {
        localStorage.setItem('papirando_cars_cache', JSON.stringify(updated));
        sessionStorage.setItem('papirando_cars', JSON.stringify(updated));
      } catch (e) {}
      setNovaCarreira({ nome: '', icone: '', capa: '', categoriaId: '' });
    } else {
      alert('Erro ao adicionar carreira: ' + error.message);
    }
  };

  const removeCarreira = async (id) => {
    if (!window.confirm('Tem certeza que deseja excluir esta carreira?')) return;
    const { error } = await supabase.from('carreiras').delete().eq('id', id);
    if (!error) {
      const updated = carreiras.filter(c => c.id !== id);
      setCarreiras(updated);
      try {
        localStorage.setItem('papirando_cars_cache', JSON.stringify(updated));
        sessionStorage.setItem('papirando_cars', JSON.stringify(updated));
      } catch (e) {}
    } else {
      alert('Erro ao remover carreira: ' + error.message);
    }
  };

  const editCarreira = (carreira) => {
    setEditandoCarreira({ ...carreira });
  };


  const saveEditCarreira = async () => {
    if (!editandoCarreira.nome) return alert('Preencha o nome');
    const { error } = await supabase.from('carreiras').upsert([editandoCarreira]);
    if (!error) {
      const updated = carreiras.map(c => c.id === editandoCarreira.id ? editandoCarreira : c);
      setCarreiras(updated);
      try {
        localStorage.setItem('papirando_cars_cache', JSON.stringify(updated));
        sessionStorage.setItem('papirando_cars', JSON.stringify(updated));
      } catch (e) {}
      setEditandoCarreira(null);
    } else {
      alert('Erro ao editar carreira: ' + error.message);
    }
  };

  const cancelEditCarreira = () => {
    setEditandoCarreira(null);
  };

  const handleDragStartCarreira = (e, index) => {
    setDraggedCarreira(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragEnterCarreira = (e, index) => {
    if (draggedCarreira === index || draggedCarreira === null) return;
    const items = [...carreiras];
    const draggedItemContent = items[draggedCarreira];
    items.splice(draggedCarreira, 1);
    items.splice(index, 0, draggedItemContent);
    setDraggedCarreira(index);
    setCarreiras(items);
  };

  const handleDragEndCarreira = async () => {
    setDraggedCarreira(null);
    // Atualizar no banco (se a coluna existir, senão só ordena localmente por hora)
    const updates = carreiras.map((c, i) => ({ 
      id: c.id, nome: c.nome, icone: c.icone, capa: c.capa, categoriaId: c.categoriaId, ordem: i + 1 
    }));
    const { error } = await supabase.from('carreiras').upsert(updates);
    if (error) {
      console.error("Erro ao salvar ordem das carreiras:", error);
      alert("Erro ao salvar ordem das carreiras no banco: " + error.message);
    }
  };

  const moverCarreira = async (carreiraId, direcao) => {
    const index = carreiras.findIndex(c => c.id === carreiraId);
    if (index === -1) return;
    const novoIndex = direcao === 'cima' ? index - 1 : index + 1;
    if (novoIndex < 0 || novoIndex >= carreiras.length) return;
    
    const novas = [...carreiras];
    const item = novas.splice(index, 1)[0];
    novas.splice(novoIndex, 0, item);
    setCarreiras(novas);
    
    const updates = novas.map((c, i) => ({ 
      id: c.id, nome: c.nome, icone: c.icone, capa: c.capa, categoriaId: c.categoriaId || c.categoria_id, ordem: i + 1 
    }));
    await supabase.from('carreiras').upsert(updates);
  };


  const compressImage = (file, maxWidth = 1200, maxHeight = 675, quality = 0.85) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          let width = img.width;
          let height = img.height;
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(dataUrl);
        };
        img.onerror = reject;
        img.src = event.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const handleFileUpload = async (e, target) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImage(file);
      if (target === 'novo') {
        setNovoPreparatorio(prev => ({ ...prev, logo: dataUrl }));
      } else if (target === 'edit') {
        setEditandoPreparatorio(prev => ({ ...prev, logo: dataUrl }));
      } else if (target === 'carreira_nova') {
        setNovaCarreira(prev => ({ ...prev, capa: dataUrl }));
      } else if (target === 'carreira_edit') {
        setEditandoCarreira(prev => ({ ...prev, capa: dataUrl }));
      }
    } catch (err) {
      console.error('Erro ao processar imagem:', err);
      alert('Erro ao carregar imagem do computador. Tente outra imagem.');
    }
  };

  const addPreparatorio = async () => {
    if (!novoPreparatorio.nome) return alert('Digite o nome');
    const id = slugify(novoPreparatorio.nome);
    // Como a coluna 'capa' não existe, usamos 'logo' para armazenar a imagem (URL ou Base64)
    const novo = { 
      id, 
      nome: novoPreparatorio.nome, 
      logo: novoPreparatorio.logo || '📚', 
      cor: novoPreparatorio.cor || '#1a237e' 
    };
    const { error } = await supabase.from('preparatorios').upsert([novo]);
    if (!error) {
      setPreparatorios([...preparatorios, novo]);
      setNovoPreparatorio({ nome: '', logo: '', capa: '', cor: '#1a237e' });
    } else {
      console.error('Erro ao adicionar preparatório:', error);
      alert('Erro ao adicionar preparatório: ' + (error.message || 'Verifique o console'));
    }
  };

  const editPreparatorio = (prep) => {
    setEditandoPreparatorio({ ...prep });
  };

  const cancelEditPreparatorio = () => {
    setEditandoPreparatorio(null);
  };

  const saveEditPreparatorio = async () => {
    if (!editandoPreparatorio.nome) return alert('Preencha o nome');
    const dadosParaSalvar = {
      id: editandoPreparatorio.id,
      nome: editandoPreparatorio.nome,
      logo: editandoPreparatorio.logo,
      cor: editandoPreparatorio.cor,
      atualizado: editandoPreparatorio.atualizado ?? false,
      descricao_atualizacao: editandoPreparatorio.descricao_atualizacao || 'Novas aulas adicionadas',
      data_atualizacao: editandoPreparatorio.data_atualizacao || null
    };
    const { error } = await supabase.from('preparatorios').upsert([dadosParaSalvar]);
    if (!error) {
      setPreparatorios(preparatorios.map(p => p.id === editandoPreparatorio.id ? { ...p, ...dadosParaSalvar } : p));
      setEditandoPreparatorio(null);
    } else {
      alert('Erro ao editar preparatório');
    }
  };

  const removerBadgePrep = async (prepId) => {
    await supabase.from('preparatorios').update({ atualizado: false, data_atualizacao: null }).eq('id', prepId);
    setPreparatorios(prev => prev.map(p => p.id === prepId ? { ...p, atualizado: false, data_atualizacao: null } : p));
    setEditandoPreparatorio(prev => prev ? { ...prev, atualizado: false, data_atualizacao: null } : prev);
  };

  const removePreparatorio = async (id) => {
    const { error } = await supabase.from('preparatorios').delete().eq('id', id);
    if (!error) {
      setPreparatorios(preparatorios.filter(p => p.id !== id));
    } else {
      alert('Erro ao remover preparatório');
    }
  };


  // ========== CRUD DISCIPLINAS (SUPABASE) ========== 
  const addDisciplina = async (prepId) => {
    if (!novaDisciplina.nome || !prepId) return alert('Preencha o nome');
    const id = `${prepId}_${slugify(novaDisciplina.nome)}`;
    const ordem = getDisciplinasPorPrep(prepId).length + 1;
    const nova = { id, nome: novaDisciplina.nome, icone: novaDisciplina.icone, preparatorioId: prepId, ordem };
    const dbNova = { id, nome: novaDisciplina.nome, icone: novaDisciplina.icone, preparatorio_id: prepId, ordem };
    const { error } = await supabase.from('disciplinas').upsert([dbNova]);
    if (!error) {
      setDisciplinas([...disciplinas, nova]);
      setNovaDisciplina({ nome: '', icone: '', preparatorioId: '' });
    } else {
      alert('Erro ao adicionar disciplina: ' + error.message);
    }
  };

  const removeDisciplina = async (id) => {
    const modulosDaDisc = modulos.filter(m => String(m.disciplinaId || m.disciplina_id) === String(id));
    for (const mod of modulosDaDisc) {
      await supabase.from('aulas').delete().eq('modulo_id', mod.id);
    }
    await supabase.from('modulos').delete().eq('disciplina_id', id);
    await supabase.from('disciplinas').delete().eq('id', id);
    
    setDisciplinas(disciplinas.filter(d => d.id !== id));
    setModulos(modulos.filter(m => String(m.disciplinaId || m.disciplina_id) !== String(id)));
    setAulas(aulas.filter(a => !modulosDaDisc.some(mod => mod.id === (a.moduloId || a.modulo_id))));
  };

  const saveEditDisciplina = async () => {
    if (!editandoDisciplina.nome) return alert('Preencha o nome');
    const dbUpdate = {
      id: editandoDisciplina.id,
      nome: editandoDisciplina.nome,
      icone: editandoDisciplina.icone,
      preparatorio_id: editandoDisciplina.preparatorioId || editandoDisciplina.preparatorio_id
    };
    const { error } = await supabase.from('disciplinas').update(dbUpdate).eq('id', editandoDisciplina.id);
    if (!error) {
      setDisciplinas(disciplinas.map(d => d.id === editandoDisciplina.id ? editandoDisciplina : d));
      setEditandoDisciplina(null);
    } else {
      alert('Erro ao editar disciplina');
    }
  };

  // ========== MIGRAÇÃO: Corrige IDs de disciplinas quebrados ========== 
  // Renomeia o ID primário da disciplina no banco, atualizando as chaves estrangeiras dos módulos
  // e registros de progresso. Não apaga nenhum dado.
  const migrarIdDisciplina = async (disc) => {
    const prepId = disc.preparatorioId || disc.preparatorio_id;
    const novoId = `${prepId}_${slugify(disc.nome)}`;
    if (novoId === disc.id) {
      alert('O ID já está correto, nenhuma migração necessária.');
      return;
    }
    const confirmar = window.confirm(
      `Migrar ID da disciplina:\n\nDE: ${disc.id}\nPARA: ${novoId}\n\nIsso atualizará todos os módulos vinculados. Confirmar?`
    );
    if (!confirmar) return;

    try {
      // 1. Insere a disciplina com o novo ID (preservando todos os dados)
      const { error: insErr } = await supabase.from('disciplinas').insert([{
        id: novoId,
        nome: disc.nome,
        icone: disc.icone || '',
        preparatorio_id: prepId,
        ordem: disc.ordem || 1,
      }]);
      if (insErr) { alert('Erro ao criar disciplina com novo ID: ' + insErr.message); return; }

      // 2. Atualiza todos os módulos para apontar para o novo ID
      const { error: modErr } = await supabase.from('modulos')
        .update({ disciplina_id: novoId })
        .eq('disciplina_id', disc.id);
      if (modErr) { alert('Erro ao atualizar módulos: ' + modErr.message); return; }

      // 3. Remove a disciplina com o ID antigo
      await supabase.from('disciplinas').delete().eq('id', disc.id);

      // 4. Atualiza o estado local
      setDisciplinas(prev => prev.map(d => d.id === disc.id
        ? { ...d, id: novoId }
        : d
      ));
      setModulos(prev => prev.map(m =>
        String(m.disciplinaId || m.disciplina_id) === String(disc.id)
          ? { ...m, disciplinaId: novoId, disciplina_id: novoId }
          : m
      ));

      alert(`✅ Migração concluída!\nNovo ID: ${novoId}\n\nA URL das aulas dessa disciplina agora funcionará corretamente.`);
    } catch (err) {
      alert('Erro inesperado na migração: ' + err.message);
    }
  };

  // ========== CRUD MÓDULOS (SUPABASE) ========== 
  const handleDropModulo = async (e, targetId, discId) => {
    e.preventDefault();
    if (!draggedModulo || draggedModulo === targetId) return;

    const modsList = [...getModulosPorDisciplina(discId)];
    const draggedIdx = modsList.findIndex(m => m.id === draggedModulo);
    const targetIdx = modsList.findIndex(m => m.id === targetId);
    
    if (draggedIdx === -1 || targetIdx === -1) return;

    const [draggedItem] = modsList.splice(draggedIdx, 1);
    modsList.splice(targetIdx, 0, draggedItem);

    const updates = modsList.map((m, i) => ({ id: m.id, ordem: i + 1 }));

    setModulos(prev => prev.map(m => {
      const update = updates.find(u => u.id === m.id);
      return update ? { ...m, ordem: update.ordem } : m;
    }));

    try {
      const results = await Promise.all(updates.map(u => supabase.from('modulos').update({ ordem: u.ordem }).eq('id', u.id)));
      const err = results.find(r => r.error);
      if (err) {
        throw err.error;
      }
    } catch (error) {
      console.error("Erro ao salvar ordem dos módulos:", error);
      alert("Erro ao salvar ordem dos módulos: " + error.message);
    }
    setDraggedModulo(null);
  };
  const handleDropDisciplina = async (e, targetId, prepId) => {
    e.preventDefault();
    if (!draggedDisciplina || draggedDisciplina === targetId) return;

    const discList = [...getDisciplinasPorPrep(prepId)];
    const draggedIdx = discList.findIndex(d => d.id === draggedDisciplina);
    const targetIdx = discList.findIndex(d => d.id === targetId);
    
    if (draggedIdx === -1 || targetIdx === -1) return;

    const [draggedItem] = discList.splice(draggedIdx, 1);
    discList.splice(targetIdx, 0, draggedItem);

    const updates = discList.map((d, i) => ({ id: d.id, ordem: i + 1 }));

    setDisciplinas(prev => prev.map(d => {
      const update = updates.find(u => u.id === d.id);
      return update ? { ...d, ordem: update.ordem } : d;
    }));

    try {
      const results = await Promise.all(updates.map(u => supabase.from('disciplinas').update({ ordem: u.ordem }).eq('id', u.id)));
      const err = results.find(r => r.error);
      if (err) {
        throw err.error;
      }
    } catch (error) {
      console.error("Erro ao salvar ordem das disciplinas:", error);
      alert("Erro ao salvar ordem das disciplinas: " + error.message);
    }
    setDraggedDisciplina(null);
  };

  const addModulo = async (discId) => {
    if (!novoModulo.nome || !discId) return alert('Preencha o nome do módulo');
    const id = `mod_${Date.now()}`;
    const ordem = getModulosPorDisciplina(discId).length + 1;
    const novo = { id, nome: novoModulo.nome, disciplinaId: discId, ordem };
    const dbNovo = { id, nome: novoModulo.nome, disciplina_id: discId, ordem };
    const { error } = await supabase.from('modulos').upsert([dbNovo]);
    if (!error) {
      setModulos([...modulos, novo]);
      setNovoModulo({ nome: '', disciplinaId: '' });
    } else {
      alert('Erro ao adicionar módulo: ' + error.message);
    }
  };

  const removeModulo = async (id) => {
    await supabase.from('aulas').delete().eq('modulo_id', id);
    const { error } = await supabase.from('modulos').delete().eq('id', id);
    if (!error) {
      setAulas(aulas.filter(a => String(a.moduloId || a.modulo_id) !== String(id)));
      setModulos(modulos.filter(m => m.id !== id));
    } else {
      alert('Erro ao remover módulo');
    }
  };

  const saveEditModulo = async () => {
    if (!editandoModulo.nome) return alert('Preencha o nome');
    const targetDiscId = editandoModulo.disciplinaId || editandoModulo.disciplina_id;
    const moduloOriginal = modulos.find(m => m.id === editandoModulo.id);
    const discMudou = moduloOriginal && (moduloOriginal.disciplinaId || moduloOriginal.disciplina_id) !== targetDiscId;
    const novaOrdem = discMudou ? (getModulosPorDisciplina(targetDiscId).length + 1) : editandoModulo.ordem;

    const dbUpdate = {
      id: editandoModulo.id,
      nome: editandoModulo.nome,
      disciplina_id: targetDiscId,
      ...(discMudou ? { ordem: novaOrdem } : {})
    };
    const { error } = await supabase.from('modulos').update(dbUpdate).eq('id', editandoModulo.id);
    if (!error) {
      const atualizado = {
        ...editandoModulo,
        disciplinaId: targetDiscId,
        disciplina_id: targetDiscId,
        ...(discMudou ? { ordem: novaOrdem } : {})
      };
      setModulos(modulos.map(m => m.id === editandoModulo.id ? atualizado : m));
      setEditandoModulo(null);
    } else {
      alert('Erro ao editar módulo: ' + error.message);
    }
  };

  const abrirModalMoverModulo = (origemDiscId, origemPrepId, moduloInicialId = null) => {
    const modsOrigem = getModulosPorDisciplina(origemDiscId);
    const selecionados = moduloInicialId
      ? [moduloInicialId]
      : modsOrigem.map(m => m.id);
    setModalMoverModulo({
      origemDiscId,
      origemPrepId,
      modulosSelecionados: selecionados,
      destinoPrepId: origemPrepId,
      destinoDiscId: '',
      movendo: false
    });
  };

  const confirmarMoverModulos = async () => {
    if (!modalMoverModulo) return;
    const { origemDiscId, origemPrepId, modulosSelecionados, destinoPrepId, destinoDiscId } = modalMoverModulo;
    if (!modulosSelecionados || modulosSelecionados.length === 0) {
      return alert('Selecione pelo menos um módulo para mover.');
    }
    if (!destinoDiscId) {
      return alert('Selecione a disciplina de destino.');
    }
    if (destinoDiscId === origemDiscId) {
      return alert('A disciplina de destino deve ser diferente da disciplina atual.');
    }

    setModalMoverModulo(prev => ({ ...prev, movendo: true }));
    try {
      let ordemBase = getModulosPorDisciplina(destinoDiscId).length + 1;
      const novasOrdens = {};
      modulosSelecionados.forEach(modId => {
        novasOrdens[modId] = ordemBase++;
      });

      const results = await Promise.all(
        modulosSelecionados.map(modId =>
          supabase
            .from('modulos')
            .update({ disciplina_id: destinoDiscId, ordem: novasOrdens[modId] })
            .eq('id', modId)
        )
      );
      const err = results.find(r => r.error);
      if (err) throw err.error;

      // Se moveu para outro preparatório, atualiza vínculos desse módulo também
      if (destinoPrepId && origemPrepId && destinoPrepId !== origemPrepId) {
        await Promise.all(
          modulosSelecionados.map(modId =>
            supabase
              .from('vinculos')
              .update({ preparatorio_id: destinoPrepId })
              .eq('preparatorio_id', origemPrepId)
              .eq('modulo_id', modId)
          )
        );
        setVinculos(prev => {
          const next = { ...prev };
          Object.keys(next).forEach(carrId => {
            const origPrep = next[carrId]?.[origemPrepId];
            if (!origPrep?.modulos) return;
            modulosSelecionados.forEach(modId => {
              if (origPrep.modulos[modId]) {
                if (!next[carrId][destinoPrepId]) next[carrId][destinoPrepId] = { modulos: {} };
                if (!next[carrId][destinoPrepId].modulos) next[carrId][destinoPrepId].modulos = {};
                next[carrId][destinoPrepId].modulos[modId] = origPrep.modulos[modId];
                delete origPrep.modulos[modId];
              }
            });
          });
          return next;
        });
      }

      const selecionadosSet = new Set(modulosSelecionados);
      setModulos(prev =>
        prev.map(m =>
          selecionadosSet.has(m.id)
            ? { ...m, disciplinaId: destinoDiscId, disciplina_id: destinoDiscId, ordem: novasOrdens[m.id] }
            : m
        )
      );

      setModalMoverModulo(null);
      alert(`✅ ${modulosSelecionados.length} módulo(s) movido(s) com sucesso com todas as suas aulas!`);
    } catch (e) {
      console.error('Erro ao mover módulo(s):', e);
      alert('Erro ao mover módulo(s): ' + (e.message || e));
      setModalMoverModulo(prev => prev ? { ...prev, movendo: false } : null);
    }
  };


  // ========== AUTO-FETCH YOUTUBE: Busca título e duração pelo ID ==========
  const buscarDadosYoutube = async (idParam = null) => {
    let videoId = (idParam !== null ? idParam : novaAula.videoId).trim();
    if (!videoId) return;

    if (videoId.includes('youtube.com') || videoId.includes('youtu.be')) {
      const match = videoId.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([^"&?\/\s]{11})/);
      if (match && match[1]) {
        videoId = match[1];
        setNovaAula(prev => ({ ...prev, videoId }));
      } else {
        if (idParam === null) alert('Link inválido. Cole o ID do vídeo ou o link padrão do YouTube.');
        return;
      }
    }

    setFetchingYoutube(true);

    // 1. Busca Título via oEmbed (Independente, atualiza a tela na hora)
    const promiseTitulo = fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`)
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && data.title) {
          setNovaAula(prev => ({ ...prev, titulo: data.title }));
          return true;
        }
        return false;
      })
      .catch(() => false);

    // 2. Busca Duração via IFrame Oculto (Melhorado)
    const promiseDuracao = new Promise((resolve) => {
      const timeout = setTimeout(() => resolve(false), 7000); // 7s de limite

      const container = document.createElement('div');
      container.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;';
      document.body.appendChild(container);

      const iframe = document.createElement('iframe');
      iframe.id = `yt-fetch-${videoId}`;
      // Adicionado autoplay=1, mute=1 e origin para forçar o carregamento dos metadados
      iframe.src = `https://www.youtube.com/embed/${videoId}?enablejsapi=1&autoplay=1&mute=1&origin=${window.location.origin}`;
      iframe.allow = 'autoplay';
      container.appendChild(iframe);

      const onMessage = (event) => {
        try {
          const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          // Pega a duração de qualquer evento que o YouTube enviar que contenha a info
          if (data?.info?.duration) {
            const secs = Math.round(data.info.duration);
            const mm = Math.floor(secs / 60).toString().padStart(2, '0');
            const ss = (secs % 60).toString().padStart(2, '0');
            clearTimeout(timeout);
            window.removeEventListener('message', onMessage);
            document.body.removeChild(container);
            setNovaAula(prev => ({ ...prev, duracao: `${mm}:${ss}` }));
            resolve(true);
          }
        } catch (_) {}
      };

      window.addEventListener('message', onMessage);

      iframe.onload = () => {
        // Envia os comandos para a API do player assim que o iframe carrega
        setTimeout(() => {
          iframe.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1 }), '*');
          iframe.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onReady'] }), '*');
          iframe.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'playVideo' }), '*');
        }, 500);
      };
    });

    // Aguarda ambas terminarem apenas para tirar o "⏳ Buscando..."
    const [temTitulo, temDuracao] = await Promise.all([promiseTitulo, promiseDuracao]);
    setFetchingYoutube(false);

    if (!temTitulo && !temDuracao) {
      if (idParam === null) alert('Não foi possível buscar automaticamente. Preencha manualmente.');
    } else if (temTitulo && !temDuracao) {
      // Removido o alert irritante para quando só a duração falha, 
      // pois o usuário já está vendo o resultado na tela.
      console.warn("Duração não detectada pelo IFrame.");
    }
  };

  // ========== CRUD AULAS (SUPABASE) ==========
  const addAula = async (modId) => {
    if (!novaAula.titulo || !novaAula.videoId || !modId) return alert('Preencha título e ID do YouTube');
    
    let extractedVideoId = novaAula.videoId;
    // Extrai o ID se o usuário colou o link completo do Youtube
    if (extractedVideoId.includes('youtube.com') || extractedVideoId.includes('youtu.be')) {
      const match = extractedVideoId.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([^"&?\/\s]{11})/);
      if (match && match[1]) {
        extractedVideoId = match[1];
      } else {
        return alert('Link do YouTube inválido. Cole apenas o ID do vídeo ou o link padrão.');
      }
    }

    const id = `aula_${Date.now()}`;
    const nivelFinal = nivelNovaAula;
    const ordemFinal = parseInt(novaAula.ordem) || 1;
    const dbNova = {
      id,
      titulo: novaAula.titulo,
      duracao: novaAula.duracao || null,
      video_id: extractedVideoId,
      modulo_id: modId,
      nivel: nivelFinal,
      ordem: ordemFinal
    };
    const { data, error } = await supabase.from('aulas').insert([dbNova]).select();
    if (!error) {
      const nova = { id, titulo: novaAula.titulo, duracao: novaAula.duracao || null, videoId: extractedVideoId, pdf_url: novaAula.pdf_url || null, moduloId: modId, nivel: nivelFinal, ordem: ordemFinal };
      setAulas(prev => [...prev, nova].sort((a, b) => (a.ordem || 1) - (b.ordem || 1)));
      setNovaAula({ titulo: '', videoId: '', ordem: 1 });

      // === AUTO-DETECTAR PREPARATÓRIO E MARCAR COMO ATUALIZADO ===
      try {
        const modulo = modulos.find(m => m.id === modId);
        const discId = modulo?.disciplinaId || modulo?.disciplina_id;
        const disciplina = disciplinas.find(d => d.id === discId);
        const prepId = disciplina?.preparatorioId || disciplina?.preparatorio_id;
        if (prepId) {
          await supabase.from('preparatorios').update({
            atualizado: true,
            data_atualizacao: new Date().toISOString()
          }).eq('id', prepId);
          // Atualiza o estado local também
          setPreparatorios(prev => prev.map(p =>
            p.id === prepId
              ? { ...p, atualizado: true, data_atualizacao: new Date().toISOString() }
              : p
          ));
        }
      } catch (e) {
        console.warn('Não foi possível marcar preparatório como atualizado:', e);
      }
      // ============================================================
    } else {
      alert('Erro ao adicionar aula: ' + (error.message || JSON.stringify(error)));
    }
  };

  const mudarNivelDeTodasAulas = async (modId, novoNivel) => {
    if (!window.confirm(`Deseja alterar o nível de TODAS as aulas deste módulo para ${novoNivel.toUpperCase()}?`)) return;

    const aulasDoModulo = getAulasPorModulo(modId);
    if (aulasDoModulo.length === 0) return alert('Este módulo não possui aulas para alterar.');

    const { error } = await supabase
      .from('aulas')
      .update({ nivel: novoNivel })
      .eq('modulo_id', modId);

    if (error) {
      alert('Erro ao atualizar aulas: ' + error.message);
      return;
    }

    setAulas(prev => prev.map(a => String(a.moduloId || a.modulo_id) === String(modId) ? { ...a, nivel: novoNivel } : a));
    alert('Aulas atualizadas com sucesso!');
  };

  const updateAula = async () => {
    if (!editandoAula) return;
    const nivelFinal = editandoAula.nivel || 'basico';
    const ordemFinal = parseInt(editandoAula.ordem) || 1;
    const dbUpdate = {
      titulo: editandoAula.titulo,
      video_id: editandoAula.videoId,
      duracao: editandoAula.duracao,
      nivel: nivelFinal,
      ordem: ordemFinal
    };
    const { error } = await supabase
      .from('aulas')
      .update(dbUpdate)
      .eq('id', editandoAula.id);
    if (!error) {
      setAulas(prev => prev
        .map(a => a.id === editandoAula.id ? { ...editandoAula, nivel: nivelFinal, ordem: ordemFinal } : a)
        .sort((a, b) => (a.ordem || 1) - (b.ordem || 1)));
      setEditandoAula(null);
    } else {
      alert('Erro ao editar aula: ' + (error.message || ''));
    }
  };

  // ========== DRAG AND DROP DE AULAS ==========
  const handleDragStart = (e, aulaId) => {
    setDragAulaId(aulaId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, aulaId) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (aulaId !== dragAulaId) setDragOverAulaId(aulaId);
  };

  const handleDrop = async (e, aulaAlvoId, modId) => {
    e.preventDefault();
    if (!dragAulaId || dragAulaId === aulaAlvoId) {
      setDragAulaId(null);
      setDragOverAulaId(null);
      return;
    }

    // Pegar lista do módulo ordenada
    const aulasDoMod = aulas
      .filter(a => (a.moduloId || a.modulo_id) === modId)
      .sort((a, b) => (a.ordem || 1) - (b.ordem || 1));

    const idxDrag = aulasDoMod.findIndex(a => a.id === dragAulaId);
    const idxAlvo = aulasDoMod.findIndex(a => a.id === aulaAlvoId);
    if (idxDrag === -1 || idxAlvo === -1) return;

    // Reordenar a lista localmente
    const novaLista = [...aulasDoMod];
    const [removida] = novaLista.splice(idxDrag, 1);
    novaLista.splice(idxAlvo, 0, removida);

    // Atribuir novas ordens 1,2,3...
    const updates = novaLista.map((a, i) => ({ id: a.id, ordem: i + 1 }));

    // Salvar no banco (atualiza cada uma)
    try {
      const results = await Promise.all(
        updates.map(u => supabase.from('aulas').update({ ordem: u.ordem }).eq('id', u.id))
      );
      const err = results.find(r => r.error);
      if (err) {
        throw err.error;
      }
    } catch (error) {
      console.error("Erro ao salvar ordem das aulas:", error);
      alert("Erro ao salvar ordem das aulas: " + error.message);
    }

    // Atualiza estado local
    setAulas(prev => {
      const outros = prev.filter(a => (a.moduloId || a.modulo_id) !== modId);
      const atualizadas = updates.map(u => {
        const original = prev.find(a => a.id === u.id);
        return { ...original, ordem: u.ordem };
      });
      return [...outros, ...atualizadas].sort((a, b) => (a.ordem || 1) - (b.ordem || 1));
    });

    setDragAulaId(null);
    setDragOverAulaId(null);
  };

  const removeAula = async (id) => {
    const { error } = await supabase.from('aulas').delete().eq('id', id);
    if (!error) {
      setAulas(aulas.filter(a => a.id !== id));
    } else {
      alert('Erro ao remover aula');
    }
  };


  // ========== VÍNCULOS (SUPABASE) ========== 
  const salvarVinculos = async (novoVinculos) => {
    setVinculos(novoVinculos);
    try {
      const { error } = await supabase.from('vinculos').upsert([{ id: 1, data: novoVinculos }]);
      if (error) console.error('Erro ao salvar vínculos no Supabase:', error);
    } catch (err) {
      console.error('Erro inesperado ao salvar vínculos:', err);
    }
  };

  const togglePrepVinculo = async (carreiraId, prepId) => {
    const carrVinculos = vinculos[carreiraId] || {};
    let novoVinculos;
    if (carrVinculos[prepId]) {
      const newVinculos = { ...carrVinculos };
      delete newVinculos[prepId];
      novoVinculos = { ...vinculos, [carreiraId]: newVinculos };
      await supabase.from('vinculos').delete().eq('carreira_id', carreiraId).eq('preparatorio_id', prepId);
    } else {
      novoVinculos = { ...vinculos, [carreiraId]: { ...carrVinculos, [prepId]: { modulos: {} } } };
      await supabase.from('vinculos').insert([{ carreira_id: carreiraId, preparatorio_id: prepId }]);
    }
    setVinculos(novoVinculos);
  };

  const isPrepVinculado = (carreiraId, prepId) => !!vinculos[carreiraId]?.[prepId];


  const toggleModuloVinculo = async (carreiraId, prepId, moduloId) => {
    const carrVinculos = vinculos[carreiraId] || {};
    const prepVinculos = carrVinculos[prepId] || { modulos: {} };
    if (!prepVinculos.modulos) prepVinculos.modulos = {};

    const modsAtual = prepVinculos.modulos;
    let novoVinculos;

    if (modsAtual[moduloId]) {
      // Desmarca o módulo: remove do estado local e apaga todos os vínculos de aulas desse módulo no banco
      const newMods = { ...modsAtual };
      delete newMods[moduloId];
      novoVinculos = { ...vinculos, [carreiraId]: { ...carrVinculos, [prepId]: { ...prepVinculos, modulos: newMods } } };
      // Remove vínculos de aulas individuais E o vínculo sem aula_id (módulo completo), se houver
      await supabase.from('vinculos').delete().eq('carreira_id', carreiraId).eq('preparatorio_id', prepId).eq('modulo_id', moduloId);
      // Fecha o painel de aulas desse módulo
      setExpandedModuloAulas(prev => { const n = { ...prev }; delete n[moduloId]; return n; });
    } else {
      // Marca o módulo: apenas registra no estado local SEM inserir nada no banco ainda.
      // O admin deve expandir as aulas e marcar individualmente (ou usar "Sel. Módulo" para selecionar todas).
      novoVinculos = { ...vinculos, [carreiraId]: { ...carrVinculos, [prepId]: { ...prepVinculos, modulos: { ...modsAtual, [moduloId]: { aulas: {} } } } } };
      // Abre automaticamente o painel de aulas para facilitar a seleção individual
      setExpandedModuloAulas(prev => ({ ...prev, [moduloId]: true }));
    }
    setVinculos(novoVinculos);
  };

  const isModuloVinculado = (carreiraId, prepId, moduloId) => !!vinculos[carreiraId]?.[prepId]?.modulos?.[moduloId];


  const toggleAulaVinculo = async (carreiraId, prepId, moduloId, aulaId) => {
    const carrVinculos = vinculos[carreiraId] || {};
    const prepVinculos = carrVinculos[prepId] || { modulos: {} };
    if (!prepVinculos.modulos) prepVinculos.modulos = {};
    const modulo = prepVinculos.modulos[moduloId] || { aulas: {} };
    if (!modulo.aulas) modulo.aulas = {};
    
    const aulasAtual = modulo.aulas;
    let novoVinculos;
    if (aulasAtual[aulaId]) {
      const newAulas = { ...aulasAtual };
      delete newAulas[aulaId];
      novoVinculos = {
        ...vinculos,
        [carreiraId]: {
          ...carrVinculos,
          [prepId]: {
            ...prepVinculos,
            modulos: {
              ...prepVinculos.modulos,
              [moduloId]: { ...modulo, aulas: newAulas }
            }
          }
        }
      };
      await supabase.from('vinculos').delete().eq('carreira_id', carreiraId).eq('preparatorio_id', prepId).eq('modulo_id', moduloId).eq('aula_id', aulaId);
    } else {
      novoVinculos = {
        ...vinculos,
        [carreiraId]: {
          ...carrVinculos,
          [prepId]: {
            ...prepVinculos,
            modulos: {
              ...prepVinculos.modulos,
              [moduloId]: { ...modulo, aulas: { ...aulasAtual, [aulaId]: true } }
            }
          }
        }
      };
      await supabase.from('vinculos').insert([{ carreira_id: carreiraId, preparatorio_id: prepId, modulo_id: moduloId, aula_id: aulaId }]);
      // Remove qualquer registro legado do módulo sem aula_id que pudesse liberar o módulo inteiro automaticamente
      await supabase.from('vinculos').delete().eq('carreira_id', carreiraId).eq('preparatorio_id', prepId).eq('modulo_id', moduloId).is('aula_id', null);
      await marcarPrepComoAtualizado(prepId);
    }
    setVinculos(novoVinculos);
  };

  const isAulaVinculada = (carreiraId, prepId, moduloId, aulaId) => !!vinculos[carreiraId]?.[prepId]?.modulos?.[moduloId]?.aulas?.[aulaId];

  const selecionarTudoVinculo = async (carreiraId, prepId) => {
    const carrVinculos = vinculos[carreiraId] || {};
    const discDoPrep = getDisciplinasPorPrep(prepId);
    
    const novosModulos = {};
    const inserts = [];
    
    discDoPrep.forEach(disc => {
      const mods = getModulosPorDisciplina(disc.id);
      mods.forEach(mod => {
        const aulasDoMod = getAulasPorModulo(mod.id);
        const aulasObj = {};
        aulasDoMod.forEach(aula => {
          aulasObj[aula.id] = true;
          if (!isAulaVinculada(carreiraId, prepId, mod.id, aula.id)) {
            inserts.push({ carreira_id: carreiraId, preparatorio_id: prepId, modulo_id: mod.id, aula_id: aula.id });
          }
        });
        novosModulos[mod.id] = { aulas: aulasObj };
        if (!isModuloVinculado(carreiraId, prepId, mod.id)) {
          inserts.push({ carreira_id: carreiraId, preparatorio_id: prepId, modulo_id: mod.id });
        }
      });
    });
    
    const novoVinculos = {
      ...vinculos,
      [carreiraId]: {
        ...carrVinculos,
        [prepId]: { modulos: novosModulos }
      }
    };
    setVinculos(novoVinculos);
    
    // Sempre garante que o vínculo prep→carreira existe no banco,
    // independente de haver módulos/aulas a inserir.
    if (!isPrepVinculado(carreiraId, prepId)) {
      await supabase.from('vinculos').upsert([{ carreira_id: carreiraId, preparatorio_id: prepId }]);
    }

    if (inserts.length > 0) {
      // Divide os inserts em blocos de 500 para não estourar o limite de payload do Supabase (PostgREST)
      const CHUNK = 500;
      for (let i = 0; i < inserts.length; i += CHUNK) {
        const chunk = inserts.slice(i, i + CHUNK);
        await supabase.from('vinculos').upsert(chunk);
      }
      await marcarPrepComoAtualizado(prepId);
    }
    setSalvandoVinculoId(null);
    const prep = preparatorios.find(p => p.id === prepId);
    setNotificacaoVinculo({ tipo: 'sucesso', texto: `✅ Curso "${prep?.nome || prepId}" vinculado com sucesso! (${inserts.length} novas aulas)` });
  };

  const selecionarDisciplinaVinculo = async (carreiraId, prepId, discId) => {
    const carrVinculos = vinculos[carreiraId] || {};
    const prepVinculos = carrVinculos[prepId] || { modulos: {} };
    if (!prepVinculos.modulos) prepVinculos.modulos = {};

    const modsDaDisc = getModulosPorDisciplina(discId);
    const novosModulos = { ...prepVinculos.modulos };
    const inserts = [];

    modsDaDisc.forEach(mod => {
      const aulasDoMod = getAulasPorModulo(mod.id);
      const aulasObj = {};
      aulasDoMod.forEach(aula => {
        aulasObj[aula.id] = true;
        if (!isAulaVinculada(carreiraId, prepId, mod.id, aula.id)) {
          inserts.push({ carreira_id: carreiraId, preparatorio_id: prepId, modulo_id: mod.id, aula_id: aula.id });
        }
      });
      novosModulos[mod.id] = { aulas: aulasObj };
      if (!isModuloVinculado(carreiraId, prepId, mod.id)) {
        inserts.push({ carreira_id: carreiraId, preparatorio_id: prepId, modulo_id: mod.id });
      }
    });

    const novoVinculos = {
      ...vinculos,
      [carreiraId]: {
        ...carrVinculos,
        [prepId]: { ...prepVinculos, modulos: novosModulos }
      }
    };
    setVinculos(novoVinculos);

    if (inserts.length > 0) {
      const CHUNK = 500;
      for (let i = 0; i < inserts.length; i += CHUNK) {
        await supabase.from('vinculos').upsert(inserts.slice(i, i + CHUNK));
      }
      await marcarPrepComoAtualizado(prepId);
    }
    const disc = disciplinas.find(d => d.id === discId);
    setNotificacaoVinculo({ tipo: 'sucesso', texto: `✅ Disciplina "${disc?.nome || ''}" vinculada! (${modsDaDisc.length} módulo(s))` });
  };

  const selecionarModuloVinculo = async (carreiraId, prepId, moduloId) => {
    const carrVinculos = vinculos[carreiraId] || {};
    const prepVinculos = carrVinculos[prepId] || { modulos: {} };
    if (!prepVinculos.modulos) prepVinculos.modulos = {};

    const aulasDoMod = getAulasPorModulo(moduloId);
    const aulasObj = {};
    const inserts = [];

    aulasDoMod.forEach(aula => {
      aulasObj[aula.id] = true;
      if (!isAulaVinculada(carreiraId, prepId, moduloId, aula.id)) {
        inserts.push({ carreira_id: carreiraId, preparatorio_id: prepId, modulo_id: moduloId, aula_id: aula.id });
      }
    });

    const novoVinculos = {
      ...vinculos,
      [carreiraId]: {
        ...carrVinculos,
        [prepId]: {
          ...prepVinculos,
          modulos: {
            ...prepVinculos.modulos,
            [moduloId]: { aulas: aulasObj }
          }
        }
      }
    };
    setVinculos(novoVinculos);

    if (inserts.length > 0) {
      const CHUNK = 500;
      for (let i = 0; i < inserts.length; i += CHUNK) {
        const chunk = inserts.slice(i, i + CHUNK);
        await supabase.from('vinculos').upsert(chunk);
      }
      await marcarPrepComoAtualizado(prepId);
    }
    const mod = modulos.find(m => m.id === moduloId);
    setNotificacaoVinculo({ tipo: 'sucesso', texto: `✅ ${aulasDoMod.length} aula(s) do módulo "${mod?.nome || ''}" vinculadas!` });
  };

  /** Vincula um preparatório completo (todas as aulas) com 1 clique */
  const vincularPrepCompleto = async (carreiraId, prepId) => {
    setSalvandoVinculoId(prepId);
    // Garante vínculo base
    if (!isPrepVinculado(carreiraId, prepId)) {
      const carrVinculos = vinculos[carreiraId] || {};
      setVinculos({ ...vinculos, [carreiraId]: { ...carrVinculos, [prepId]: { modulos: {} } } });
      await supabase.from('vinculos').upsert([{ carreira_id: carreiraId, preparatorio_id: prepId }]);
    }
    await selecionarTudoVinculo(carreiraId, prepId);
  };

  /** Desvincula completamente um preparatório e todas suas aulas de uma carreira */
  const desvincularPrep = async (carreiraId, prepId) => {
    const prep = preparatorios.find(p => p.id === prepId);
    if (!window.confirm(`Deseja desvincular completamente o curso "${prep?.nome || prepId}" desta carreira? Todas as aulas serão removidas.`)) return;
    setSalvandoVinculoId(prepId);
    await supabase.from('vinculos').delete().eq('carreira_id', carreiraId).eq('preparatorio_id', prepId);
    const carrVinculos = { ...(vinculos[carreiraId] || {}) };
    delete carrVinculos[prepId];
    setVinculos({ ...vinculos, [carreiraId]: carrVinculos });
    setSalvandoVinculoId(null);
    setNotificacaoVinculo({ tipo: 'sucesso', texto: `🗑️ Curso "${prep?.nome || prepId}" desvinculado com sucesso!` });
  };

  /** Vincula TODOS os preparatórios a uma carreira de uma só vez */
  const vincularTodosPreps = async (carreiraId) => {
    if (!window.confirm(`Deseja vincular TODOS os ${preparatorios.length} cursos a esta carreira com todas as aulas?`)) return;
    setSalvandoVinculoId('todos');
    for (const prep of preparatorios) {
      await vincularPrepCompleto(carreiraId, prep.id);
    }
    setSalvandoVinculoId(null);
    setNotificacaoVinculo({ tipo: 'sucesso', texto: `✅ Todos os ${preparatorios.length} cursos vinculados com sucesso!` });
  };

  /** Desvincula todos os preparatórios de uma carreira */
  const desvincularTodosPreps = async (carreiraId) => {
    const carreira = carreiras.find(c => c.id === carreiraId);
    if (!window.confirm(`Deseja DESVINCULAR TODOS os cursos da carreira "${carreira?.nome || carreiraId}"? Isso removerá todos os vínculos.`)) return;
    setSalvandoVinculoId('todos');
    await supabase.from('vinculos').delete().eq('carreira_id', carreiraId);
    const novoVinculos = { ...vinculos };
    delete novoVinculos[carreiraId];
    setVinculos(novoVinculos);
    setSalvandoVinculoId(null);
    setNotificacaoVinculo({ tipo: 'sucesso', texto: `🗑️ Todos os vínculos da carreira removidos!` });
  };

  /** Atualiza a categoria de uma carreira para 'livre' diretamente */
  const atualizarCategoriaParaLivre = async (categoriaId) => {
    const { error } = await supabase.from('categorias').update({ tipo_acesso: 'livre' }).eq('id', categoriaId);
    if (!error) {
      const updated = categorias.map(c => c.id === categoriaId ? { ...c, tipo_acesso: 'livre' } : c);
      setCategorias(updated);
      try {
        localStorage.setItem('papirando_cats_cache', JSON.stringify(updated));
        sessionStorage.setItem('papirando_cats', JSON.stringify(updated));
      } catch (e) {}
      setNotificacaoVinculo({ tipo: 'sucesso', texto: `✅ Categoria atualizada para "Livre" — agora visível para todos os alunos!` });
    } else {
      setNotificacaoVinculo({ tipo: 'erro', texto: `❌ Erro ao atualizar categoria: ${error.message}` });
    }
  };

  const marcarPrepComoAtualizado = async (prepId) => {
    try {
      await supabase.from('preparatorios').update({
        atualizado: true,
        data_atualizacao: new Date().toISOString()
      }).eq('id', prepId);
      
      setPreparatorios(prev => prev.map(p =>
        p.id === prepId
          ? { ...p, atualizado: true, data_atualizacao: new Date().toISOString() }
          : p
      ));
    } catch (e) {
      console.warn('Não foi possível marcar preparatório como atualizado:', e);
    }
  };

  // Helpers
  const getPreparatorioNome = (id) => preparatorios.find(p => p.id === id)?.nome || '?';
  const getDisciplinaNome = (id) => disciplinas.find(d => d.id === id)?.nome || '?';
  const getModuloNome = (id) => modulos.find(m => m.id === id)?.nome || '?';
  const getDisciplinasPorPrep = (prepId) => disciplinas.filter(d => (d.preparatorioId || d.preparatorio_id) === prepId).sort((a,b) => (a.ordem || 999) - (b.ordem || 999) || String(a.id).localeCompare(String(b.id)));
  const getModulosPorDisciplina = (discId) => modulos.filter(m => (m.disciplinaId || m.disciplina_id) === discId).sort((a,b) => (a.ordem || 999) - (b.ordem || 999) || String(a.id).localeCompare(String(b.id)));
  const getAulasPorModulo = (modId) => aulas.filter(a => (a.moduloId || a.modulo_id) === modId).sort((a,b) => (a.ordem || 999) - (b.ordem || 999) || String(a.id).localeCompare(String(b.id)));

  const menuItems = [
    { id: 'categorias', nome: '📁 Categorias', icone: '📁' },
    { id: 'carreiras', nome: '🎯 Carreiras', icone: '🎯' },
    { id: 'preparatorios', nome: '🎓 Preparatórios', icone: '🎓' },
    { id: 'vincular', nome: '🔗 Vincular', icone: '🔗' },
    { id: 'documentos', nome: '📄 Documentos', icone: '📄' },
    { id: 'usuarios', nome: '👥 Usuários', icone: '👥' },
    { id: 'sessoes', nome: '📱 Sessões Ativas', icone: '📱' },
    { id: 'metricas', nome: '📊 Indicadores', icone: '📊' },
    { id: 'config_abas', nome: '⚙️ Abas do Site', icone: '⚙️' },
    { id: 'metricas_questoes', nome: '📈 Métricas (Questões)', icone: '📈' },
    { id: 'questoes', nome: '📝 Banco de Questões', icone: '📝' },
  ];

  const ehAdmin = authIsAdmin || isAdminBanco || userEmail === 'rodrigoalmeidja@gmail.com' || (authUser?.email && authUser.email.toLowerCase() === 'rodrigoalmeidja@gmail.com');

  if (!authChecked || (authLoading && !ehAdmin)) {
    return (
      <div style={{ color: '#fff', padding: 40, textAlign: 'center', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        Verificando permissões de administrador...
      </div>
    );
  }

  if (!ehAdmin) {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: '#0A0A0A', color: '#FFF', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>🔒</div>
        <h2 style={{ fontSize: '1.8rem', fontWeight: 800, marginBottom: '12px' }}>Acesso Restrito</h2>
        <p style={{ color: '#AAA', marginBottom: '24px', maxWidth: '420px', fontSize: '15px' }}>
          Este painel é exclusivo para administradores da plataforma.
        </p>
        <button
          onClick={() => navigate('/')}
          style={{ backgroundColor: '#E50914', color: '#FFF', border: 'none', padding: '12px 28px', borderRadius: '8px', fontWeight: 700, cursor: 'pointer' }}
        >
          ← Voltar ao Início
        </button>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <button onClick={() => navigate('/')} style={{...styles.backButton, padding: '8px 16px', borderRadius: '8px', backgroundColor: 'transparent', border: `1px solid ${isDarkMode ? '#333' : '#CCC'}`, color: isDarkMode ? '#FFF' : '#333', cursor: 'pointer'}}>← Voltar ao Site</button>
        <h1 style={styles.title}>👑 Painel Administrativo</h1>
        <div style={{display: 'flex', gap: '12px'}}>
          <button onClick={() => setIsDarkMode(!isDarkMode)} style={{padding: '8px 16px', borderRadius: '8px', backgroundColor: isDarkMode ? '#333' : '#E0E0E0', border: 'none', color: isDarkMode ? '#FFF' : '#333', cursor: 'pointer'}}>
            {isDarkMode ? '☀️ Modo Claro' : '🌙 Modo Escuro'}
          </button>
          <button onClick={seedDadosPadrao} style={{...styles.saveButtonSmall, backgroundColor: '#FF9800', padding: '8px 16px'}}>⬇ Inicializar dados padrão</button>
          <button onClick={salvarTudo} style={{...styles.saveButtonSmall, padding: '8px 16px'}}>💾 Salvar Tudo</button>
        </div>
      </header>
      <div style={styles.mainContainer}>
        <div style={styles.sidebar}>
          {menuItems.map(item => (
            <button
              key={item.id}
              onClick={() => { setActiveMenu(item.id); setSelectedPrepId(null); }}
              style={{ ...styles.menuButton, ...(activeMenu === item.id ? styles.menuButtonActive : {}) }}
            >
              {item.icone} {item.nome}
            </button>
          ))}
        </div>
        <div style={styles.content}>
          {activeMenu === 'categorias' && (
            <div>
              <h2 style={{color: '#fff', marginBottom: 20}}>Gerenciar Categorias</h2>
              <div style={styles.formCard}>
                <h3 style={{color: '#F5F5F5', marginBottom: '12px'}}>Nova Categoria</h3>
                <div style={styles.addForm}>
                  <input style={styles.input} placeholder="Nome (Ex: Tribunais)" value={novaCategoria.nome} onChange={e => setNovaCategoria({...novaCategoria, nome: e.target.value})} />
                  <input style={styles.inputSmall} placeholder="Ícone (Ex: ⚖️)" value={novaCategoria.icone} onChange={e => setNovaCategoria({...novaCategoria, icone: e.target.value})} />
                  <select
                    style={styles.select}
                    value={novaCategoria.tipo_acesso}
                    onChange={e => setNovaCategoria({...novaCategoria, tipo_acesso: e.target.value})}
                  >
                    <option value="livre">🌐 Livre (Visível para todos os alunos)</option>
                    <option value="basico">🟢 Básico (Requer login)</option>
                    <option value="medio">🔵 Médio (Requer plano Médio ou Premium)</option>
                    <option value="premium">🟡 Premium (Apenas plano Premium)</option>
                    <option value="admin">🔴 Apenas Admin — OCULTO PARA ALUNOS</option>
                  </select>
                  <button style={styles.addButton} onClick={addCategoria}>Adicionar</button>
                </div>
              </div>
              <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                {categorias.filter(c => c.id !== 'sys_config_abas' && c.id !== 'sys_config_metricas').map(cat => (
                  <div key={cat.id} style={styles.item}>
                    {editandoCategoria?.id === cat.id ? (
                      <div style={{display: 'flex', gap: '8px', flex: 1, alignItems: 'center', flexWrap: 'wrap'}}>
                        <input style={styles.inputSmall} value={editandoCategoria.icone} onChange={e => setEditandoCategoria({...editandoCategoria, icone: e.target.value})} placeholder="Ícone" />
                        <input style={styles.input} value={editandoCategoria.nome} onChange={e => setEditandoCategoria({...editandoCategoria, nome: e.target.value})} placeholder="Nome" />
                        <select
                          style={styles.select}
                          value={editandoCategoria.tipo_acesso || 'livre'}
                          onChange={e => setEditandoCategoria({...editandoCategoria, tipo_acesso: e.target.value})}
                        >
                          <option value="livre">🌐 Livre (todos)</option>
                          <option value="basico">🟢 Básico</option>
                          <option value="medio">🔵 Médio</option>
                          <option value="premium">🟡 Premium</option>
                          <option value="admin">🔴 Admin (Apenas Admins)</option>
                        </select>
                        <div style={{display: 'flex', gap: '8px'}}>
                          <button style={styles.saveButton} onClick={saveEditCategoria}>Salvar</button>
                          <button style={styles.deleteButton} onClick={cancelEditCategoria}>Cancelar</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <span style={{color: '#F5F5F5', fontWeight: 'bold'}}>{cat.icone} {cat.nome}</span>
                        <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}>
                          <span style={{
                            fontSize: '11px',
                            fontWeight: '700',
                            padding: '3px 10px',
                            borderRadius: '12px',
                            background:
                              cat.tipo_acesso === 'admin'   ? 'linear-gradient(135deg, #e50914, #b20710)' :
                              cat.tipo_acesso === 'premium' ? 'linear-gradient(135deg, #f5a623, #e8880a)' :
                              cat.tipo_acesso === 'medio'   ? 'linear-gradient(135deg, #4a90e2, #2c6fbd)' :
                              cat.tipo_acesso === 'basico'  ? 'linear-gradient(135deg, #27ae60, #1e8449)' :
                              'linear-gradient(135deg, #555, #333)',
                            color: '#fff',
                            textTransform: 'uppercase',
                            letterSpacing: '0.5px'
                          }}>
                            {cat.tipo_acesso === 'admin'   ? '🔴 Admin' :
                             cat.tipo_acesso === 'premium' ? '⭐ Premium' :
                             cat.tipo_acesso === 'medio'   ? '🔵 Médio' :
                             cat.tipo_acesso === 'basico'  ? '🟢 Básico' :
                             '🌐 Livre'}
                          </span>
                          <div style={styles.actionButtons}>
                            <button style={styles.editButton} onClick={() => setEditandoCategoria(cat)}>Editar</button>
                            <button style={styles.deleteButton} onClick={() => removeCategoria(cat.id)}>Excluir</button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeMenu === 'metricas_questoes' && (
            <div>
              <h2 style={{color: '#fff', marginBottom: 20}}>Configuração de Métricas de Desempenho</h2>
              <div style={styles.formCard}>
                <p style={{color: '#AAA', marginBottom: '20px'}}>
                  Configure os níveis de desempenho baseados na Taxa de Acerto em Questões. O sistema usará esses valores na aba "Minha Evolução" do aluno.
                </p>
                
                <div style={{display: 'flex', flexDirection: 'column', gap: '16px'}}>
                  {configMetricas.map((metrica, idx) => (
                    <div key={metrica.id} style={{ display: 'flex', gap: '12px', alignItems: 'center', backgroundColor: '#1A1A20', padding: '16px', borderRadius: '8px', flexWrap: 'wrap' }}>
                      <div style={{display: 'flex', flexDirection: 'column', width: '60px'}}>
                        <span style={{fontSize: '12px', color: '#888'}}>Ícone</span>
                        <input style={{...styles.input, textAlign: 'center'}} value={metrica.icone} onChange={e => {
                          const newCfg = [...configMetricas];
                          newCfg[idx].icone = e.target.value;
                          setConfigMetricas(newCfg);
                        }} />
                      </div>
                      <div style={{display: 'flex', flexDirection: 'column', flex: 1, minWidth: '200px'}}>
                        <span style={{fontSize: '12px', color: '#888'}}>Nome do Nível</span>
                        <input style={styles.input} value={metrica.nome} onChange={e => {
                          const newCfg = [...configMetricas];
                          newCfg[idx].nome = e.target.value;
                          setConfigMetricas(newCfg);
                        }} />
                      </div>
                      <div style={{display: 'flex', flexDirection: 'column', width: '80px'}}>
                        <span style={{fontSize: '12px', color: '#888'}}>Mín (%)</span>
                        <input style={styles.input} type="number" step="0.01" value={metrica.min} onChange={e => {
                          const newCfg = [...configMetricas];
                          newCfg[idx].min = parseFloat(e.target.value);
                          setConfigMetricas(newCfg);
                        }} />
                      </div>
                      <div style={{display: 'flex', flexDirection: 'column', width: '80px'}}>
                        <span style={{fontSize: '12px', color: '#888'}}>Máx (%)</span>
                        <input style={styles.input} type="number" step="0.01" value={metrica.max} onChange={e => {
                          const newCfg = [...configMetricas];
                          newCfg[idx].max = parseFloat(e.target.value);
                          setConfigMetricas(newCfg);
                        }} />
                      </div>
                      <div style={{display: 'flex', flexDirection: 'column', width: '100px'}}>
                        <span style={{fontSize: '12px', color: '#888'}}>Cor (Hex)</span>
                        <input style={styles.input} value={metrica.cor} onChange={e => {
                          const newCfg = [...configMetricas];
                          newCfg[idx].cor = e.target.value;
                          setConfigMetricas(newCfg);
                        }} />
                      </div>
                      <button style={{background: 'none', border: 'none', color: '#E53935', cursor: 'pointer', marginTop: '16px'}} onClick={() => {
                        setConfigMetricas(configMetricas.filter(m => m.id !== metrica.id));
                      }}>
                        ❌ Remover
                      </button>
                    </div>
                  ))}
                </div>

                <div style={{display: 'flex', gap: '16px', marginTop: '24px'}}>
                  <button 
                    onClick={() => {
                      const newId = Math.max(...configMetricas.map(m => m.id), 0) + 1;
                      setConfigMetricas([...configMetricas, { id: newId, icone: '🎯', nome: 'Novo Nível', min: 0, max: 0, cor: '#FFFFFF' }]);
                    }}
                    style={{...styles.addButton, flex: 1}}
                  >
                    ➕ Adicionar Nível
                  </button>
                  <button 
                    onClick={async () => {
                      const { error } = await supabase.from('categorias').upsert([{ 
                        id: 'sys_config_metricas', 
                        nome: JSON.stringify(configMetricas), 
                        icone: '', 
                        tipo_acesso: 'admin' 
                      }]);
                      if (!error) alert('Métricas de Desempenho salvas com sucesso!');
                      else alert('Erro ao salvar: ' + error.message);
                    }} 
                    style={{...styles.saveButton, flex: 1}}
                  >
                    💾 Salvar Configuração de Métricas
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeMenu === 'config_abas' && (
            <div>
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: '10px'}}>
                <div>
                  <h2 style={{color: '#fff', margin: 0}}>Gerenciar Abas do Site</h2>
                  <p style={{color: '#888', fontSize: '13px', margin: '4px 0 0 0'}}>
                    Todas as abas ativas aparecem automaticamente no controle individual de cada usuário.
                  </p>
                </div>
              </div>

              {/* LISTA DINÂMICA DE ABAS */}
              <div style={{display: 'flex', flexDirection: 'column', gap: '15px'}}>
                {Object.entries(configAbas).map(([key, cfg]) => {
                  const ehPadrao = ['documentos', 'evolucao', 'questoes', 'desempenho_questoes'].includes(key);
                  return (
                    <div key={key} style={styles.formCard}>
                      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px'}}>
                        <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}>
                          <span style={{fontSize: '18px'}}>{cfg.label?.split(' ')[0] || '📁'}</span>
                          <input 
                            type="text"
                            value={cfg.label || key}
                            onChange={e => {
                              const novoLabel = e.target.value;
                              setConfigAbas(prev => ({
                                ...prev,
                                [key]: { ...prev[key], label: novoLabel }
                              }));
                            }}
                            style={{
                              ...styles.input,
                              width: '260px',
                              fontWeight: 'bold',
                              fontSize: '14px',
                              padding: '6px 10px'
                            }}
                            placeholder="Nome / Emoji da Aba"
                          />
                          <span style={{color: '#666', fontSize: '11px', fontFamily: 'monospace'}}>
                            (ID: {key})
                          </span>
                        </div>

                        {!ehPadrao && (
                          <button
                            onClick={() => {
                              if (window.confirm(`Deseja remover a aba personalizada "${cfg.label || key}"?`)) {
                                setConfigAbas(prev => {
                                  const novo = { ...prev };
                                  delete novo[key];
                                  return novo;
                                });
                              }
                            }}
                            style={{
                              ...styles.smallButton,
                              backgroundColor: 'rgba(244, 67, 54, 0.2)',
                              border: '1px solid #f44336',
                              color: '#ff7961',
                              padding: '4px 8px',
                              fontSize: '11px'
                            }}
                            title="Excluir esta aba personalizada"
                          >
                            🗑️ Remover Aba
                          </button>
                        )}
                      </div>

                      <div style={{display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap'}}>
                        <label style={{display: 'flex', alignItems: 'center', gap: '8px', color: '#FFF', cursor: 'pointer'}}>
                          <input 
                            type="checkbox" 
                            checked={cfg.ativo ?? true}
                            onChange={e => setConfigAbas({
                              ...configAbas, 
                              [key]: { ...configAbas[key], ativo: e.target.checked }
                            })}
                            style={{width: '18px', height: '18px'}}
                          />
                          Aba Ativa (Visível)
                        </label>
                        
                        <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                          <span style={{color: '#AAA'}}>Plano Mínimo Geral:</span>
                          <select 
                            style={styles.select}
                            value={cfg.plano || 'basico'}
                            onChange={e => setConfigAbas({
                              ...configAbas, 
                              [key]: { ...configAbas[key], plano: e.target.value }
                            })}
                          >
                            <option value="basico">🟢 Básico (Todos)</option>
                            <option value="medio">🔵 Médio</option>
                            <option value="premium">🟡 Premium</option>
                            <option value="admin">🔴 Admin (Apenas Admins)</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* CARD: ADICIONAR NOVA ABA PERSONALIZADA */}
              <div style={{...styles.formCard, marginTop: '25px', border: '1px dashed #FFD700', backgroundColor: 'rgba(255, 215, 0, 0.03)'}}>
                <h3 style={{color: '#FFD700', marginBottom: '12px', fontSize: '15px'}}>
                  ✨ Adicionar Nova Aba ao Sistema
                </h3>
                <div style={{display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end'}}>
                  <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                    <span style={{fontSize: '11px', color: '#AAA'}}>Identificador (slug sem espaço):</span>
                    <input 
                      type="text" 
                      placeholder="ex: simulados"
                      value={novaAbaKey}
                      onChange={e => setNovaAbaKey(e.target.value.toLowerCase().trim().replace(/[^a-z0-9_]/g, ''))}
                      style={{...styles.input, width: '180px', padding: '6px 10px'}}
                    />
                  </div>
                  <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                    <span style={{fontSize: '11px', color: '#AAA'}}>Nome com Ícone:</span>
                    <input 
                      type="text" 
                      placeholder="ex: 🎯 Simulados"
                      value={novaAbaLabel}
                      onChange={e => setNovaAbaLabel(e.target.value)}
                      style={{...styles.input, width: '220px', padding: '6px 10px'}}
                    />
                  </div>
                  <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                    <span style={{fontSize: '11px', color: '#AAA'}}>Plano Mínimo Padrão:</span>
                    <select 
                      style={{...styles.select, padding: '7px 10px'}}
                      value={novaAbaPlano}
                      onChange={e => setNovaAbaPlano(e.target.value)}
                    >
                      <option value="basico">🟢 Básico (Todos)</option>
                      <option value="medio">🔵 Médio</option>
                      <option value="premium">🟡 Premium</option>
                      <option value="admin">🔴 Admin (Apenas Admins)</option>
                    </select>
                  </div>
                  <button
                    onClick={() => {
                      if (!novaAbaKey) {
                        alert('Por favor, informe o identificador da aba (ex: simulados).');
                        return;
                      }
                      if (configAbas[novaAbaKey]) {
                        alert(`Já existe uma aba com o identificador "${novaAbaKey}".`);
                        return;
                      }
                      const labelFinal = novaAbaLabel.trim() || `📁 ${novaAbaKey}`;
                      setConfigAbas(prev => ({
                        ...prev,
                        [novaAbaKey]: {
                          ativo: true,
                          plano: novaAbaPlano,
                          label: labelFinal
                        }
                      }));
                      setNovaAbaKey('');
                      setNovaAbaLabel('');
                      alert(`Aba "${labelFinal}" adicionada! Lembre-se de clicar em "Salvar Configuração de Abas" abaixo.`);
                    }}
                    style={{
                      ...styles.saveButton,
                      backgroundColor: '#FFD700',
                      color: '#000',
                      fontWeight: 'bold',
                      padding: '8px 16px',
                      fontSize: '13px'
                    }}
                  >
                    + Adicionar Aba
                  </button>
                </div>
              </div>

              <div style={{marginTop: '30px'}}>
                <button 
                  onClick={async () => {
                    const { error } = await supabase.from('categorias').upsert([{ 
                      id: 'sys_config_abas', 
                      nome: JSON.stringify(configAbas), 
                      icone: '', 
                      tipo_acesso: 'admin' 
                    }]);
                    if (!error) alert('Configurações de Abas salvas com sucesso!');
                    else alert('Erro ao salvar: ' + error.message);
                  }} 
                  style={{...styles.saveButton, padding: '12px 24px', fontSize: '16px'}}
                >
                  💾 Salvar Configuração de Abas
                </button>
              </div>
            </div>
          )}

          {activeMenu === 'questoes' && (
            <AdminQuestoes />
          )}

          {activeMenu === 'carreiras' && (() => {
            const carreirasFiltradas = carreiras.filter(c =>
              !buscaCarreira || (c.nome || '').toLowerCase().includes(buscaCarreira.toLowerCase())
            );

            // Categorias que devem ser mostradas com base no filtro
            const categoriasExibir = categorias.filter(cat =>
              filtroCategoriaCarreira === 'todas' || filtroCategoriaCarreira === cat.id
            );

            // Carreiras sem categoria válida
            const carreirasSemCat = carreirasFiltradas.filter(c =>
              !categorias.some(cat => cat.id === (c.categoriaId || c.categoria_id))
            );

            return (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: 20 }}>
                <div>
                  <h2 style={{color: '#fff', margin: 0}}>Gerenciar Carreiras por Categoria</h2>
                  <p style={{color: '#888', margin: '4px 0 0', fontSize: '13px'}}>
                    Organize, edite e crie as carreiras agrupadas dentro do seu próprio grupo de categoria.
                  </p>
                </div>
              </div>

              {/* CARD DE NOVA CARREIRA */}
              <div style={{ ...styles.formCard, padding: '20px', marginBottom: '20px' }}>
                <h3 style={{color: '#F5F5F5', margin: '0 0 14px 0', fontSize: '16px'}}>➕ Nova Carreira</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <input
                      style={{ ...styles.input, flex: 2, minWidth: '200px' }}
                      placeholder="Nome da Carreira (ex: PMPE, PMAL, PCPE...)"
                      value={novaCarreira.nome}
                      onChange={e => setNovaCarreira({...novaCarreira, nome: e.target.value})}
                    />
                    <input
                      style={{ ...styles.inputSmall, width: '65px', textAlign: 'center', fontSize: '16px' }}
                      placeholder="Ícone"
                      value={novaCarreira.icone}
                      onChange={e => setNovaCarreira({...novaCarreira, icone: e.target.value})}
                      title="Emoji ou ícone"
                    />
                    <select
                      style={{ ...styles.select, flex: 1.5, minWidth: '180px' }}
                      value={novaCarreira.categoriaId}
                      onChange={e => setNovaCarreira({...novaCarreira, categoriaId: e.target.value})}
                    >
                      <option value="">Selecione a Categoria *</option>
                      {categorias.map(cat => (
                        <option key={cat.id} value={cat.id}>{cat.icone} {cat.nome}</option>
                      ))}
                    </select>
                  </div>

                  {/* CAPA DA CARREIRA */}
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <label style={{
                      backgroundColor: '#2e7d32', color: '#FFF', padding: '9px 16px',
                      borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold',
                      display: 'inline-flex', alignItems: 'center', gap: '6px'
                    }}>
                      📁 Desktop
                      <input type="file" style={{ display: 'none' }} accept="image/*" onChange={(e) => handleFileUpload(e, 'carreira_nova')} />
                    </label>
                    <input
                      style={{ ...styles.input, flex: 1, minWidth: '200px' }}
                      placeholder="URL da Capa da Carreira (opcional)"
                      value={novaCarreira.capa}
                      onChange={e => setNovaCarreira({...novaCarreira, capa: e.target.value})}
                    />
                    {novaCarreira.capa && (
                      <button
                        type="button"
                        onClick={() => setNovaCarreira({ ...novaCarreira, capa: '' })}
                        style={{ background: 'transparent', border: '1px solid #c62828', color: '#ff6b6b', padding: '6px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '11px' }}
                      >
                        ✕ Limpar
                      </button>
                    )}
                    <button style={{ ...styles.addButton, padding: '10px 24px', fontSize: '13px', fontWeight: 'bold' }} onClick={addCarreira}>
                      Adicionar Carreira
                    </button>
                  </div>
                </div>
              </div>

              {/* BARRA DE FILTROS POR CATEGORIA + BUSCA */}
              <div style={{
                backgroundColor: '#161616', border: '1px solid #2a2a2a', borderRadius: '12px',
                padding: '14px 16px', marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '12px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <span style={{ color: '#AAA', fontSize: '12px', fontWeight: 'bold' }}>
                    📂 Filtrar por Grupo de Categoria:
                  </span>
                  <input
                    type="text"
                    placeholder="🔍 Buscar carreira por nome..."
                    value={buscaCarreira}
                    onChange={e => setBuscaCarreira(e.target.value)}
                    style={{
                      padding: '7px 12px', borderRadius: '8px', border: '1px solid #444',
                      backgroundColor: '#111', color: '#FFF', fontSize: '12px', minWidth: '220px', outline: 'none'
                    }}
                  />
                </div>

                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setFiltroCategoriaCarreira('todas')}
                    style={{
                      padding: '6px 14px', borderRadius: '999px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold',
                      border: 'none', transition: 'all 0.15s',
                      backgroundColor: filtroCategoriaCarreira === 'todas' ? '#2196F3' : '#222',
                      color: filtroCategoriaCarreira === 'todas' ? '#FFF' : '#AAA'
                    }}
                  >
                    🌟 Todas as Categorias ({carreiras.length})
                  </button>
                  {categorias.map(cat => {
                    const qtd = carreiras.filter(c => (c.categoriaId || c.categoria_id) === cat.id).length;
                    const isAtivo = filtroCategoriaCarreira === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setFiltroCategoriaCarreira(cat.id)}
                        style={{
                          padding: '6px 14px', borderRadius: '999px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold',
                          border: `1px solid ${isAtivo ? '#2196F3' : '#333'}`, transition: 'all 0.15s',
                          backgroundColor: isAtivo ? 'rgba(33, 150, 243, 0.25)' : '#1e1e1e',
                          color: isAtivo ? '#90CAF9' : '#AAA',
                          display: 'flex', alignItems: 'center', gap: '6px'
                        }}
                      >
                        <span>{cat.icone || '📁'}</span>
                        <span>{cat.nome}</span>
                        <span style={{ fontSize: '10px', backgroundColor: isAtivo ? '#2196F3' : '#333', color: '#FFF', padding: '1px 6px', borderRadius: '999px' }}>
                          {qtd}
                        </span>
                      </button>
                    );
                  })}
                  {carreirasSemCat.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFiltroCategoriaCarreira('sem_categoria')}
                      style={{
                        padding: '6px 14px', borderRadius: '999px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold',
                        border: '1px solid #f57c00', transition: 'all 0.15s',
                        backgroundColor: filtroCategoriaCarreira === 'sem_categoria' ? '#f57c00' : 'rgba(245,124,0,0.15)',
                        color: filtroCategoriaCarreira === 'sem_categoria' ? '#FFF' : '#ffb74d'
                      }}
                    >
                      ⚠️ Sem Categoria ({carreirasSemCat.length})
                    </button>
                  )}
                </div>
              </div>

              {/* LISTA DAS CARREIRAS AGRUPADAS POR CATEGORIA */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {categoriasExibir.map(cat => {
                  const carreirasDesteGrupo = carreirasFiltradas.filter(c =>
                    (c.categoriaId || c.categoria_id) === cat.id
                  );

                  return (
                    <div
                      key={cat.id}
                      style={{
                        backgroundColor: '#181818', borderRadius: '14px', border: '1px solid #2e2e2e',
                        overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.3)'
                      }}
                    >
                      {/* CABEÇALHO DO GRUPO DA CATEGORIA */}
                      <div style={{
                        padding: '14px 18px', backgroundColor: '#202020', borderBottom: '1px solid #333',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span style={{ fontSize: '22px' }}>{cat.icone || '📁'}</span>
                          <div>
                            <span style={{ color: '#FFF', fontWeight: 'bold', fontSize: '15px' }}>{cat.nome}</span>
                            <span style={{ color: '#888', fontSize: '12px', marginLeft: '8px' }}>
                              ({carreirasDesteGrupo.length} carreira{carreirasDesteGrupo.length === 1 ? '' : 's'})
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setNovaCarreira(prev => ({ ...prev, categoriaId: cat.id }));
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          style={{
                            padding: '6px 12px', borderRadius: '6px', border: '1px solid #444',
                            backgroundColor: '#2a2a2a', color: '#90CAF9', fontSize: '11px', fontWeight: 'bold',
                            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px'
                          }}
                        >
                          ➕ Adicionar nesta categoria
                        </button>
                      </div>

                      {/* LISTA DE CARREIRAS PERTENCENTES A ESTA CATEGORIA */}
                      <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {carreirasDesteGrupo.map((carr) => (
                          <div
                            key={carr.id}
                            style={{
                              backgroundColor: '#222', borderRadius: '10px', border: '1px solid #333',
                              padding: '12px 16px', transition: 'all 0.15s'
                            }}
                          >
                            {editandoCarreira?.id === carr.id ? (
                              /* FORMULÁRIO DE EDIÇÃO DA CARREIRA */
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                  <input
                                    style={{ ...styles.inputSmall, width: '55px', textAlign: 'center' }}
                                    value={editandoCarreira.icone}
                                    onChange={e => setEditandoCarreira({...editandoCarreira, icone: e.target.value})}
                                    placeholder="Ícone"
                                  />
                                  <input
                                    style={{ ...styles.input, flex: 2, minWidth: '180px' }}
                                    value={editandoCarreira.nome}
                                    onChange={e => setEditandoCarreira({...editandoCarreira, nome: e.target.value})}
                                    placeholder="Nome da Carreira"
                                  />
                                  <select
                                    style={{ ...styles.select, flex: 1.5, minWidth: '160px' }}
                                    value={editandoCarreira.categoriaId}
                                    onChange={e => setEditandoCarreira({...editandoCarreira, categoriaId: e.target.value})}
                                  >
                                    {categorias.map(c => <option key={c.id} value={c.id}>{c.icone} {c.nome}</option>)}
                                  </select>
                                </div>
                                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                  <label style={{ ...styles.addButton, padding: '8px 14px', fontSize: '11px', whiteSpace: 'nowrap', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                                    📁 Desktop
                                    <input type="file" style={{ display: 'none' }} accept="image/*" onChange={(e) => handleFileUpload(e, 'carreira_edit')} />
                                  </label>
                                  <input
                                    style={{ ...styles.input, flex: 1, minWidth: '200px' }}
                                    value={editandoCarreira.capa || ''}
                                    placeholder="URL da Capa"
                                    onChange={e => setEditandoCarreira({...editandoCarreira, capa: e.target.value})}
                                  />
                                  <button style={styles.saveButtonSmall} onClick={saveEditCarreira}>💾 Salvar</button>
                                  <button style={styles.cancelButtonSmall} onClick={cancelEditCarreira}>Cancelar</button>
                                </div>
                              </div>
                            ) : (
                              /* VISUALIZAÇÃO NORMAL DA CARREIRA */
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                  {/* BOTÕES DE REORDENAR */}
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                    <button
                                      type="button"
                                      onClick={() => moverCarreira(carr.id, 'cima')}
                                      style={{ background: 'transparent', border: 'none', color: '#777', cursor: 'pointer', fontSize: '11px', padding: '0 2px' }}
                                      title="Mover para cima"
                                    >▲</button>
                                    <button
                                      type="button"
                                      onClick={() => moverCarreira(carr.id, 'baixo')}
                                      style={{ background: 'transparent', border: 'none', color: '#777', cursor: 'pointer', fontSize: '11px', padding: '0 2px' }}
                                      title="Mover para baixo"
                                    >▼</button>
                                  </div>

                                  {/* MINI CAPA OU ÍCONE */}
                                  {carr.capa ? (
                                    <img src={carr.capa} alt="" style={{ width: '42px', height: '42px', borderRadius: '8px', objectFit: 'cover', border: '1px solid #444' }} />
                                  ) : (
                                    <span style={{ fontSize: '24px' }}>{renderIcon(carr.icone)}</span>
                                  )}

                                  <div>
                                    <div style={{ color: '#FFF', fontWeight: 'bold', fontSize: '14px' }}>
                                      {carr.nome}
                                    </div>
                                    <div style={{ color: '#777', fontSize: '11px', marginTop: '2px' }}>
                                      ID: <code>{carr.id}</code>
                                    </div>
                                  </div>
                                </div>

                                <div style={{ display: 'flex', gap: '6px' }}>
                                  <button style={styles.editButton} onClick={() => editCarreira(carr)}>✏️ Editar</button>
                                  <button style={styles.deleteButton} onClick={() => removeCarreira(carr.id)}>🗑️ Excluir</button>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}

                        {carreirasDesteGrupo.length === 0 && (
                          <div style={{ color: '#666', textAlign: 'center', padding: '20px', fontSize: '12px' }}>
                            Nenhuma carreira encontrada nesta categoria com os filtros aplicados.
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* SEÇÃO ESPECIAL DE CARREIRAS SEM CATEGORIA (SE HOUVER) */}
                {carreirasSemCat.length > 0 && (filtroCategoriaCarreira === 'todas' || filtroCategoriaCarreira === 'sem_categoria') && (
                  <div style={{
                    backgroundColor: '#181818', borderRadius: '14px', border: '1px solid #f57c00',
                    overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.3)'
                  }}>
                    <div style={{
                      padding: '14px 18px', backgroundColor: 'rgba(245,124,0,0.15)', borderBottom: '1px solid rgba(245,124,0,0.3)',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '20px' }}>⚠️</span>
                        <span style={{ color: '#ffb74d', fontWeight: 'bold', fontSize: '14px' }}>
                          Carreiras Sem Categoria Definida ({carreirasSemCat.length})
                        </span>
                      </div>
                      <span style={{ color: '#aaa', fontSize: '11px' }}>Clique em Editar para associar a uma categoria</span>
                    </div>

                    <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {carreirasSemCat.map(carr => (
                        <div key={carr.id} style={{ backgroundColor: '#222', borderRadius: '10px', border: '1px solid #444', padding: '12px 16px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <span style={{ fontSize: '22px' }}>{renderIcon(carr.icone)}</span>
                              <div>
                                <span style={{ color: '#FFF', fontWeight: 'bold', fontSize: '14px' }}>{carr.nome}</span>
                                <div style={{ color: '#ff9800', fontSize: '11px' }}>Categoria não vinculada</div>
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button style={styles.editButton} onClick={() => editCarreira(carr)}>✏️ Associar Categoria</button>
                              <button style={styles.deleteButton} onClick={() => removeCarreira(carr.id)}>🗑️ Excluir</button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
            );
          })()}

          {activeMenu === 'preparatorios' && (
            <div>
              {!selectedPrepId ? (
                <>
                  <h2 style={{color: '#fff', marginBottom: 20}}>Gerenciar Cursos (Preparatórios)</h2>
                  <div style={{ ...styles.formCard, padding: '20px' }}>
                    <h3 style={{color: '#F5F5F5', margin: '0 0 16px 0', fontSize: '16px'}}>➕ Adicionar Novo Curso (Preparatório)</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                        <input
                          style={{ ...styles.input, flex: 2, minWidth: '220px' }}
                          placeholder="Nome do Curso (ex: Reta Final PMPE, Gramatique...)"
                          value={novoPreparatorio.nome}
                          onChange={e => setNovoPreparatorio({ ...novoPreparatorio, nome: e.target.value })}
                        />
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <label style={{ color: '#AAA', fontSize: '12px' }}>Cor tema:</label>
                          <input
                            style={{ ...styles.inputSmall, width: '40px', height: '40px', padding: '2px', cursor: 'pointer' }}
                            type="color"
                            value={novoPreparatorio.cor}
                            onChange={e => setNovoPreparatorio({ ...novoPreparatorio, cor: e.target.value })}
                            title="Cor do Card"
                          />
                        </div>
                      </div>

                      {/* CAMPO DE CAPA DO PREPARATÓRIO COM OPÇÃO DE DESKTOP E URL */}
                      <div>
                        <label style={{ color: '#90CAF9', fontSize: '13px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                          🖼️ Capa do Curso (Destaque Visual)
                        </label>
                        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                          <label style={{
                            backgroundColor: '#2e7d32', color: '#FFF', padding: '10px 18px',
                            borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold',
                            display: 'inline-flex', alignItems: 'center', gap: '8px', boxShadow: '0 2px 8px rgba(46,125,50,0.4)',
                            transition: 'all 0.15s'
                          }}>
                            🖥️ Escolher Capa do Computador (Desktop)
                            <input
                              type="file"
                              style={{ display: 'none' }}
                              accept="image/*"
                              onChange={(e) => handleFileUpload(e, 'novo')}
                            />
                          </label>
                          <span style={{ color: '#888', fontSize: '12px' }}>ou cole uma URL/Emoji:</span>
                          <input
                            style={{ ...styles.input, flex: 1, minWidth: '200px' }}
                            placeholder="https://... ou emoji 📚"
                            value={novoPreparatorio.logo}
                            onChange={e => setNovoPreparatorio({ ...novoPreparatorio, logo: e.target.value })}
                          />
                          {novoPreparatorio.logo && (
                            <button
                              type="button"
                              onClick={() => setNovoPreparatorio({ ...novoPreparatorio, logo: '' })}
                              style={{ background: 'transparent', border: '1px solid #c62828', color: '#ff6b6b', padding: '8px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '11px' }}
                            >
                              ✕ Limpar Capa
                            </button>
                          )}
                        </div>

                        {/* PRÉ-VISUALIZAÇÃO DA CAPA DO NOVO CURSO */}
                        {novoPreparatorio.logo && (typeof novoPreparatorio.logo === 'string') && (novoPreparatorio.logo.startsWith('http') || novoPreparatorio.logo.startsWith('data:')) && (
                          <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', gap: '14px' }}>
                            <div style={{ width: '160px', height: '90px', borderRadius: '8px', overflow: 'hidden', border: '2px solid #2196F3', boxShadow: '0 4px 12px rgba(0,0,0,0.5)', position: 'relative' }}>
                              <img src={novoPreparatorio.logo} alt="Preview da Capa" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            </div>
                            <span style={{ color: '#4CAF50', fontSize: '12px', fontWeight: 'bold' }}>
                              ✅ Prévia da Capa (será exibida com destaque no card do aluno)
                            </span>
                          </div>
                        )}
                      </div>

                      <button
                        style={{ ...styles.addButton, alignSelf: 'flex-start', padding: '10px 24px', fontSize: '13px', fontWeight: 'bold' }}
                        onClick={addPreparatorio}
                      >
                        ➕ Adicionar Curso
                      </button>
                    </div>
                  </div>

                  <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                    {preparatorios.map(prep => {
                      const discDoPrep = getDisciplinasPorPrep(prep.id);
                      return (
                        <div key={prep.id} style={{...styles.treeItem, padding: '16px', cursor: 'pointer'}} onClick={() => setSelectedPrepId(prep.id)}>
                          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                            <div style={{display: 'flex', alignItems: 'center', gap: '12px'}}>
                              {renderIcon(prep.logo)}
                              <span style={styles.treeName}>{prep.nome}</span>
                              <span style={styles.treeCount}>{discDoPrep.length} disciplinas</span>
                            </div>
                            <div style={{display: 'flex', gap: '8px'}}>
                              <button style={{...styles.editButton, padding: '6px 12px'}} onClick={(e) => { e.stopPropagation(); setSelectedPrepId(prep.id); }}>Conteúdo →</button>
                              <button style={{...styles.editButton, padding: '6px 12px', backgroundColor: '#2196F3'}} onClick={(e) => { e.stopPropagation(); editPreparatorio(prep); }}>Editar</button>
                              <button style={{...styles.deleteButtonSmall, padding: '6px 12px'}} onClick={(e) => { e.stopPropagation(); removePreparatorio(prep.id); }}>Excluir</button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                // ABA ISOLADA DO PREPARATÓRIO SELECIONADO
                <div style={{backgroundColor: '#1E1E1E', padding: '24px', borderRadius: '12px', border: '1px solid #333'}}>
                  {(() => {
                    const prep = preparatorios.find(p => p.id === selectedPrepId);
                    if (!prep) {
                      setSelectedPrepId(null);
                      return null;
                    }
                    const discDoPrep = getDisciplinasPorPrep(prep.id);
                    
                    return (
                      <>
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px'}}>
                          <div style={{display: 'flex', alignItems: 'center', gap: '16px'}}>
                            <button onClick={() => setSelectedPrepId(null)} style={styles.backButton}>← Voltar</button>
                            {renderIcon(prep.logo)}
                            <h2 style={{color: '#fff', margin: 0}}>{prep.nome}</h2>
                            <button 
                              style={{...styles.miniButton, backgroundColor: '#555', marginLeft: '10px'}} 
                              onClick={() => limparEmojisGeral(prep.id)}
                              title="Remove emojis do início dos nomes automaticamente"
                            >
                              ✨ Limpar Emojis
                            </button>
                          </div>
                          <span style={styles.treeCount}>{discDoPrep.length} disciplinas</span>
                        </div>

                        <div style={{...styles.formCard, marginBottom: '24px'}}>
                          <h3 style={{color: '#F5F5F5', marginBottom: '12px'}}>Nova Disciplina</h3>
                          <div style={styles.addForm}>
                            <input style={{...styles.inputSmall, width: '120px'}} placeholder="Ícone ou URL" value={novaDisciplina.icone} onChange={e => setNovaDisciplina({...novaDisciplina, icone: e.target.value})} />
                            <input style={styles.input} placeholder="Nome da Disciplina" value={novaDisciplina.nome} onChange={e => setNovaDisciplina({...novaDisciplina, nome: e.target.value})} />
                            <button style={styles.addButton} onClick={() => addDisciplina(prep.id)}>Adicionar</button>
                          </div>
                        </div>

                        <div style={{display: 'flex', flexDirection: 'column', gap: '12px'}}>
                          {discDoPrep.map(disc => {
                            const modsDaDisc = getModulosPorDisciplina(disc.id);
                            const isDiscExpanded = expandedDisciplina === disc.id;
                            
                            return (
                              <div 
                                key={disc.id} 
                                style={{...styles.treeSubItem, borderLeft: '4px solid #2196F3', cursor: 'grab', opacity: draggedDisciplina === disc.id ? 0.5 : 1}}
                                draggable
                                onDragStart={(e) => {
                                  setDraggedDisciplina(disc.id);
                                  e.dataTransfer.effectAllowed = 'move';
                                }}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => handleDropDisciplina(e, disc.id, prep.id)}
                              >
                                <div style={styles.treeSubHeader} onClick={() => setExpandedDisciplina(isDiscExpanded ? null : disc.id)}>
                                  <span style={{cursor: 'grab', fontSize: '18px', color: '#888'}}>☰</span>
                                  {editandoDisciplina?.id === disc.id ? (
                                    <div style={{...styles.addForm, flex: 1, gap: '4px'}} onClick={e => e.stopPropagation()}>
                                      <input style={{...styles.inputSmall, width: '60px'}} placeholder="Ícone" value={editandoDisciplina.icone} onChange={e => setEditandoDisciplina({...editandoDisciplina, icone: e.target.value})} />
                                      <input style={styles.inputSmall} placeholder="Nome" value={editandoDisciplina.nome} onChange={e => setEditandoDisciplina({...editandoDisciplina, nome: e.target.value})} />
                                      <button style={styles.saveButtonSmall} onClick={saveEditDisciplina}>✓</button>
                                      <button style={styles.cancelButtonSmall} onClick={() => setEditandoDisciplina(null)}>X</button>
                                    </div>
                                  ) : (
                                    <>
                                      <span>{renderIcon(disc.icone)}</span>
                                      <span style={{...styles.treeName, fontSize: '16px'}}>{disc.nome}</span>
                                      <span style={styles.treeCount}>{modsDaDisc.length} módulos</span>
                                      <div style={{display: 'flex', gap: '4px'}}>
                                        {modsDaDisc.length > 0 && (
                                          <button
                                            style={{...styles.editButtonSmall, backgroundColor: '#6A1B9A', color: '#fff'}}
                                            onClick={(e) => { e.stopPropagation(); abrirModalMoverModulo(disc.id, prep.id, null); }}
                                            title="Mover módulos desta disciplina para outra disciplina"
                                          >⇄ Mover Módulos</button>
                                        )}
                                        <button style={styles.editButtonSmall} onClick={(e) => { e.stopPropagation(); setEditandoDisciplina(disc); }}>Editar</button>
                                        <button style={styles.deleteButtonSmall} onClick={(e) => { e.stopPropagation(); removeDisciplina(disc.id); }}>Excluir</button>
                                        {/[^\w_]/.test(disc.id) && (
                                          <button
                                            style={{...styles.editButtonSmall, backgroundColor: '#c0392b', color: '#fff', border: 'none'}}
                                            onClick={(e) => { e.stopPropagation(); migrarIdDisciplina(disc); }}
                                            title={`ID com caracteres inválidos: ${disc.id}`}
                                          >🔧 Corrigir ID</button>
                                        )}
                                      </div>
                                    </>
                                  )}
                                  <span style={styles.treeArrow}>{isDiscExpanded ? '▼' : '▶'}</span>
                                </div>
                                
                                {isDiscExpanded && (
                                  <div style={styles.treeSubChildren}>
                                    <div style={{...styles.addForm, backgroundColor: '#252525', padding: '12px', borderRadius: '8px'}}>
                                      <input style={styles.input} placeholder="Nome do Módulo (Ex: Acentuação)" value={novoModulo.nome} onChange={e => setNovoModulo({...novoModulo, nome: e.target.value})} />
                                      <button style={styles.smallButton} onClick={() => addModulo(disc.id)}>Add Módulo</button>
                                    </div>
                                    
                                    {modsDaDisc.map(mod => {
                                      const aulasDoMod = getAulasPorModulo(mod.id);
                                      const isModExpanded = expandedModulo === mod.id;
                                      
                                      return (
                                        <div 
                                          key={mod.id} 
                                          style={{...styles.treeSubSubItem, cursor: 'grab', opacity: draggedModulo === mod.id ? 0.5 : 1}}
                                          draggable
                                          onDragStart={(e) => {
                                            e.stopPropagation();
                                            setDraggedModulo(mod.id);
                                            e.dataTransfer.effectAllowed = 'move';
                                          }}
                                          onDragOver={(e) => e.preventDefault()}
                                          onDrop={(e) => {
                                            e.stopPropagation();
                                            handleDropModulo(e, mod.id, disc.id);
                                          }}
                                        >
                                          <div style={styles.treeSubSubHeader} onClick={() => setExpandedModulo(isModExpanded ? null : mod.id)}>
                                            <span style={{cursor: 'grab', fontSize: '16px', color: '#888'}}>☰</span>
                                            {editandoModulo?.id === mod.id ? (
                                              <div style={{...styles.addForm, flex: 1, gap: '6px', marginBottom: 0}} onClick={e => e.stopPropagation()}>
                                                <input style={{...styles.inputSmall, flex: 1, minWidth: '160px'}} placeholder="Nome do Módulo" value={editandoModulo.nome} onChange={e => setEditandoModulo({...editandoModulo, nome: e.target.value})} />
                                                <select
                                                  style={{...styles.inputSmall, maxWidth: '220px', cursor: 'pointer'}}
                                                  value={editandoModulo.disciplinaId || editandoModulo.disciplina_id || ''}
                                                  onChange={e => setEditandoModulo({...editandoModulo, disciplinaId: e.target.value, disciplina_id: e.target.value})}
                                                  title="Alterar disciplina deste módulo"
                                                >
                                                  {discDoPrep.map(d => (
                                                    <option key={d.id} value={d.id}>{d.nome}</option>
                                                  ))}
                                                </select>
                                                <button style={styles.saveButtonSmall} onClick={saveEditModulo}>✓</button>
                                                <button style={styles.cancelButtonSmall} onClick={() => setEditandoModulo(null)}>X</button>
                                              </div>
                                            ) : (
                                              <>
                                                <span style={{...styles.treeName, fontSize: '14px', color: '#FFF'}}>📁 {mod.nome}</span>
                                                <span style={styles.treeCount}>{aulasDoMod.length} aulas</span>
                                                <div style={{display: 'flex', gap: '4px', alignItems: 'center'}}>
                                                  <select 
                                                    style={{...styles.inputSmall, width: 'auto', padding: '2px 4px', fontSize: '11px', height: 'auto', cursor: 'pointer', backgroundColor: '#333', color: '#FFF', border: '1px solid #555'}}
                                                    onChange={(e) => {
                                                      e.stopPropagation();
                                                      if (e.target.value) {
                                                        mudarNivelDeTodasAulas(mod.id, e.target.value);
                                                        e.target.value = "";
                                                      }
                                                    }}
                                                    onClick={(e) => e.stopPropagation()}
                                                    title="Mudar nível de todas as aulas"
                                                    defaultValue=""
                                                  >
                                                    <option value="" disabled>Alterar Nível de Todos...</option>
                                                    <option value="basico">📘 Básico</option>
                                                    <option value="medio">🥈 Médio</option>
                                                    <option value="premium">🔒 Premium</option>
                                                    <option value="admin">🔴 Admin</option>
                                                  </select>
                                                  <button
                                                    style={{...styles.editButtonSmall, backgroundColor: '#8E24AA', color: '#FFF'}}
                                                    onClick={(e) => { e.stopPropagation(); abrirModalMoverModulo(disc.id, prep.id, mod.id); }}
                                                    title="Mover este módulo (e todas as suas aulas) para outra disciplina"
                                                  >⇄ Mover</button>
                                                  <button style={styles.editButtonSmall} onClick={(e) => { e.stopPropagation(); setEditandoModulo(mod); }}>Editar</button>
                                                  <button style={styles.deleteButtonSmall} onClick={(e) => { e.stopPropagation(); removeModulo(mod.id); }}>Excluir</button>
                                                </div>
                                              </>
                                            )}
                                            <span style={styles.treeArrow}>{isModExpanded ? '▼' : '▶'}</span>
                                          </div>
                                          
                                          {isModExpanded && (
                                            <div style={styles.treeSubSubChildren}>
                                              {/* Formulário fixo (sticky) para adicionar nova aula */}
                                              <div style={{position: 'sticky', top: 0, zIndex: 10, backgroundColor: '#1a1a1a', paddingBottom: '8px'}}>
                                                <div style={{...styles.addForm, backgroundColor: '#2A2A2A', padding: '12px', borderRadius: '8px', flexWrap: 'wrap', alignItems: 'flex-end'}}>
                                                <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                                                  <label style={{fontSize: '11px', color: '#AAA'}}>Título</label>
                                                  <input style={styles.inputSmall} placeholder="Título da Aula" value={novaAula.titulo} onChange={e => setNovaAula(prev => ({...prev, titulo: e.target.value}))} />
                                                </div>
                                                <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                                                  <label style={{fontSize: '11px', color: '#AAA'}}>
                                                    ID YouTube 
                                                    {fetchingYoutube && <span style={{color: '#4CAF50', marginLeft: '6px', fontSize: '9px'}}>⏳ Buscando...</span>}
                                                  </label>
                                                  <input 
                                                    style={styles.inputSmall} 
                                                    placeholder="ID do YouTube" 
                                                    value={novaAula.videoId} 
                                                    onChange={e => {
                                                      const val = e.target.value;
                                                      setNovaAula(prev => ({...prev, videoId: val}));
                                                      
                                                      // Auto-trigger if it looks like a valid ID or URL
                                                      const isId = val.trim().length === 11 && !val.includes(' ');
                                                      const isUrl = val.includes('youtube.com') || val.includes('youtu.be');
                                                      if (isId || isUrl) {
                                                        buscarDadosYoutube(val);
                                                      }
                                                    }} 
                                                  />
                                                </div>
                                                <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                                                  <label style={{fontSize: '11px', color: '#AAA'}}>Duração</label>
                                                  <input style={styles.inputSmall} placeholder="Ex: 10:00" value={novaAula.duracao || ''} onChange={e => setNovaAula(prev => ({...prev, duracao: e.target.value}))} />
                                                </div>
                                                <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                                                  <label style={{fontSize: '11px', color: '#AAA'}}>Nível</label>
                                                  <select
                                                    style={{...styles.inputSmall, cursor: 'pointer',
                                                      backgroundColor: nivelNovaAula === 'premium' ? 'rgba(229,9,20,0.15)' : nivelNovaAula === 'medio' ? 'rgba(33,150,243,0.15)' : 'rgba(76,175,80,0.15)'
                                                    }}
                                                    value={nivelNovaAula}
                                                    onChange={e => setNivelNovaAula(e.target.value)}
                                                  >
                                                    <option value="basico">📘 Básico (livre)</option>
                                                    <option value="medio">🥈 Médio</option>
                                                    <option value="premium">🔒 Premium</option>
                                                    <option value="admin">🔴 Admin (Apenas Admins)</option>
                                                  </select>
                                                </div>
                                                 <button style={{...styles.smallButton, backgroundColor: '#4CAF50'}} onClick={() => addAula(mod.id)}>+ Add Aula</button>
                                               </div>
                                              </div>{/* fim sticky */}
                                              
                                              {/* Lista de aulas com rolagem própria */}
                                              <div style={{marginTop: '4px', maxHeight: '420px', overflowY: 'auto', paddingRight: '4px'}}>
                                                {[...aulasDoMod].sort((a,b) => (a.ordem||999) - (b.ordem||999)).map((aula, aulaIdx) => (
                                                  <div
                                                    key={aula.id}
                                                    draggable={!editandoAula}
                                                    onDragStart={e => handleDragStart(e, aula.id)}
                                                    onDragOver={e => handleDragOver(e, aula.id)}
                                                    onDrop={e => handleDrop(e, aula.id, mod.id)}
                                                    onDragEnd={() => { setDragAulaId(null); setDragOverAulaId(null); }}
                                                    style={{
                                                      ...styles.aulaItem,
                                                      opacity: dragAulaId === aula.id ? 0.35 : 1,
                                                      border: dragOverAulaId === aula.id && dragAulaId !== aula.id
                                                        ? '2px dashed #2196F3'
                                                        : '1px solid transparent',
                                                      borderRadius: '6px',
                                                      transition: 'border 0.15s, opacity 0.15s',
                                                      backgroundColor: dragOverAulaId === aula.id && dragAulaId !== aula.id
                                                        ? 'rgba(33,150,243,0.06)' : 'transparent'
                                                    }}
                                                  >
                                                    {editandoAula?.id === aula.id ? (
                                                      <div style={styles.editForm}>
                                                        <div style={{display: 'flex', flexDirection: 'column', gap: '2px'}}>
                                                          <label style={{fontSize: '10px', color: '#AAA'}}>Título</label>
                                                          <input style={styles.inputSmall} value={editandoAula.titulo} onChange={e => setEditandoAula(prev => ({...prev, titulo: e.target.value}))} />
                                                        </div>
                                                        <div style={{display: 'flex', flexDirection: 'column', gap: '2px'}}>
                                                          <label style={{fontSize: '10px', color: '#AAA'}}>ID YouTube</label>
                                                          <input style={styles.inputSmall} placeholder="ID YouTube" value={editandoAula.videoId} onChange={e => setEditandoAula(prev => ({...prev, videoId: e.target.value}))} />
                                                        </div>
                                                        <div style={{display: 'flex', flexDirection: 'column', gap: '2px'}}>
                                                          <label style={{fontSize: '10px', color: '#AAA'}}>Duração</label>
                                                          <input style={styles.inputSmall} placeholder="Duração" value={editandoAula.duracao || ''} onChange={e => setEditandoAula(prev => ({...prev, duracao: e.target.value}))} />
                                                        </div>
                                                        <div style={{display: 'flex', flexDirection: 'column', gap: '2px'}}>
                                                          <label style={{fontSize: '10px', color: '#AAA'}}>Nível</label>
                                                          <select style={{...styles.inputSmall, cursor: 'pointer'}} value={editandoAula.nivel || 'basico'} onChange={e => setEditandoAula(prev => ({...prev, nivel: e.target.value}))}>
                                                            <option value="basico">📘 Básico</option>
                                                            <option value="medio">🥈 Médio</option>
                                                            <option value="premium">🔒 Premium</option>
                                                            <option value="admin">🔴 Admin (Apenas Admins)</option>
                                                          </select>
                                                        </div>
                                                        <div style={{display: 'flex', gap: '4px', alignSelf: 'flex-end'}}>
                                                          <button style={styles.saveButtonSmall} onClick={updateAula}>Salvar</button>
                                                          <button style={styles.cancelButtonSmall} onClick={() => setEditandoAula(null)}>Cancelar</button>
                                                        </div>
                                                      </div>
                                                    ) : (
                                                      <>
                                                        <div style={{display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', flex: 1}}>
                                                          <span style={{cursor: 'grab', color: '#555', fontSize: '16px', padding: '0 4px', userSelect: 'none'}} title="Arrastar para reordenar">⠿</span>
                                                          <span style={{color: '#555', fontSize: '11px', minWidth: '18px'}}>#{aulaIdx+1}</span>
                                                          <span style={{color: '#EEE', fontSize: '14px'}}>{aula.titulo}</span>
                                                          <span style={{fontSize: '11px', color: '#AAA'}}>🕒 {aula.duracao || '--:--'}</span>
                                                          <span style={{
                                                            fontSize: '10px', padding: '2px 7px', borderRadius: '999px', fontWeight: 'bold',
                                                            backgroundColor: aula.nivel === 'premium' ? 'rgba(229,9,20,0.2)' : aula.nivel === 'medio' ? 'rgba(33,150,243,0.2)' : 'rgba(76,175,80,0.2)',
                                                            color: aula.nivel === 'premium' ? '#E50914' : aula.nivel === 'medio' ? '#2196F3' : '#4CAF50',
                                                            border: `1px solid ${aula.nivel === 'premium' ? '#E50914' : aula.nivel === 'medio' ? '#2196F3' : '#4CAF50'}`
                                                          }}>
                                                            {aula.nivel === 'premium' ? '🔒 Premium' : aula.nivel === 'medio' ? '🥈 Médio' : '📘 Básico'}
                                                          </span>
                                                          <span style={{fontSize: '11px', color: '#888', backgroundColor: '#333', padding: '2px 6px', borderRadius: '4px'}}>ID: {aula.videoId}</span>
                                                        </div>
                                                        <div style={{display: 'flex', gap: '4px'}}>
                                                          <button style={styles.editButtonSmall} onClick={() => setEditandoAula(aula)}>Editar</button>
                                                          <button style={styles.deleteButtonSmall} onClick={() => removeAula(aula.id)}>X</button>
                                                        </div>
                                                      </>
                                                    )}
                                                  </div>
                                                ))}
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}

              {/* MODAL MOVER MÓDULO(S) ENTRE DISCIPLINAS */}
              {modalMoverModulo && (() => {
                const modsOrigem = getModulosPorDisciplina(modalMoverModulo.origemDiscId);
                const discsDestino = getDisciplinasPorPrep(modalMoverModulo.destinoPrepId)
                  .filter(d => d.id !== modalMoverModulo.origemDiscId);
                const discOrigemObj = disciplinas.find(d => d.id === modalMoverModulo.origemDiscId);
                const todosMarcados = modsOrigem.length > 0 && modalMoverModulo.modulosSelecionados.length === modsOrigem.length;

                return (
                  <div
                    style={{
                      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                      backgroundColor: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(4px)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      zIndex: 9999, padding: '20px'
                    }}
                    onClick={() => !modalMoverModulo.movendo && setModalMoverModulo(null)}
                  >
                    <div
                      style={{
                        backgroundColor: '#1E1E24', border: '1px solid #8E24AA',
                        borderRadius: '14px', width: '100%', maxWidth: '560px',
                        padding: '24px', color: '#FFF', boxShadow: '0 20px 50px rgba(0,0,0,0.75)',
                        maxHeight: '90vh', display: 'flex', flexDirection: 'column', gap: '16px'
                      }}
                      onClick={e => e.stopPropagation()}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3 style={{ margin: 0, fontSize: '18px', color: '#E1BEE7' }}>
                          ⇄ Mover Módulo(s) de Disciplina
                        </h3>
                        <button
                          onClick={() => !modalMoverModulo.movendo && setModalMoverModulo(null)}
                          style={{ background: 'none', border: 'none', color: '#999', fontSize: '20px', cursor: 'pointer' }}
                        >✕</button>
                      </div>

                      <div style={{ fontSize: '13px', color: '#BBB', backgroundColor: 'rgba(255,255,255,0.04)', padding: '10px 12px', borderRadius: '8px', border: '1px solid #333' }}>
                        Disciplina atual: <strong style={{ color: '#FFF' }}>{discOrigemObj?.nome || '?'}</strong>
                        <div style={{ fontSize: '11px', color: '#81C784', marginTop: '4px' }}>
                          ✓ Todas as aulas, PDFs e vínculos serão preservados automaticamente.
                        </div>
                      </div>

                      {/* Seleção de 1 ou vários módulos */}
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <span style={{ fontSize: '13px', fontWeight: '600', color: '#DDD' }}>
                            Módulos a mover ({modalMoverModulo.modulosSelecionados.length} selecionado(s)):
                          </span>
                          <button
                            type="button"
                            onClick={() => setModalMoverModulo(prev => ({
                              ...prev,
                              modulosSelecionados: todosMarcados ? [] : modsOrigem.map(m => m.id)
                            }))}
                            style={{ background: 'none', border: 'none', color: '#CE93D8', fontSize: '12px', cursor: 'pointer', fontWeight: '600' }}
                          >
                            {todosMarcados ? 'Desmarcar Todos' : 'Selecionar Todos'}
                          </button>
                        </div>
                        <div style={{
                          maxHeight: '190px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px',
                          backgroundColor: '#141419', padding: '10px', borderRadius: '8px', border: '1px solid #2F2F3A'
                        }}>
                          {modsOrigem.map(m => {
                            const marcado = modalMoverModulo.modulosSelecionados.includes(m.id);
                            const qtdAulas = getAulasPorModulo(m.id).length;
                            return (
                              <label
                                key={m.id}
                                style={{
                                  display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px',
                                  borderRadius: '6px', cursor: 'pointer',
                                  backgroundColor: marcado ? 'rgba(142, 36, 170, 0.22)' : '#1E1E24',
                                  border: `1px solid ${marcado ? '#AB47BC' : '#2C2C35'}`
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={marcado}
                                  onChange={() => setModalMoverModulo(prev => ({
                                    ...prev,
                                    modulosSelecionados: marcado
                                      ? prev.modulosSelecionados.filter(id => id !== m.id)
                                      : [...prev.modulosSelecionados, m.id]
                                  }))}
                                  style={{ accentColor: '#AB47BC', cursor: 'pointer' }}
                                />
                                <span style={{ flex: 1, fontSize: '13px', fontWeight: '500', color: '#FFF' }}>
                                  📁 {m.nome}
                                </span>
                                <span style={{ fontSize: '11px', color: '#9CA3AF' }}>
                                  {qtdAulas} aula(s)
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Preparatório de Destino */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <label style={{ fontSize: '12px', color: '#BBB', fontWeight: '600' }}>
                          Preparatório de Destino:
                        </label>
                        <select
                          style={{ ...styles.select, backgroundColor: '#141419', color: '#FFF', border: '1px solid #444', padding: '10px' }}
                          value={modalMoverModulo.destinoPrepId}
                          onChange={e => setModalMoverModulo(prev => ({
                            ...prev,
                            destinoPrepId: e.target.value,
                            destinoDiscId: ''
                          }))}
                        >
                          {preparatorios.map(p => (
                            <option key={p.id} value={p.id}>
                              {p.nome}{p.id === modalMoverModulo.origemPrepId ? ' (Preparatório Atual)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Disciplina de Destino */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <label style={{ fontSize: '12px', color: '#81C784', fontWeight: '600' }}>
                          Para (Disciplina Correta / Destino):
                        </label>
                        <select
                          style={{ ...styles.select, backgroundColor: '#141419', color: '#FFF', border: '1px solid #555', padding: '10px' }}
                          value={modalMoverModulo.destinoDiscId}
                          onChange={e => setModalMoverModulo(prev => ({ ...prev, destinoDiscId: e.target.value }))}
                        >
                          <option value="">Selecione a disciplina de destino...</option>
                          {discsDestino.map(d => (
                            <option key={d.id} value={d.id}>
                              {d.nome} ({getModulosPorDisciplina(d.id).length} módulos)
                            </option>
                          ))}
                        </select>
                        {discsDestino.length === 0 && (
                          <span style={{ fontSize: '11px', color: '#FFB74D' }}>
                            Nenhuma outra disciplina cadastrada neste preparatório. Crie a disciplina de destino primeiro.
                          </span>
                        )}
                      </div>

                      {/* Botões */}
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                        <button
                          type="button"
                          disabled={modalMoverModulo.movendo}
                          onClick={() => setModalMoverModulo(null)}
                          style={{
                            padding: '10px 18px', borderRadius: '8px', border: '1px solid #444',
                            backgroundColor: 'transparent', color: '#DDD', cursor: 'pointer', fontWeight: '600'
                          }}
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={modalMoverModulo.movendo || !modalMoverModulo.destinoDiscId || modalMoverModulo.modulosSelecionados.length === 0}
                          onClick={confirmarMoverModulos}
                          style={{
                            padding: '10px 20px', borderRadius: '8px', border: 'none',
                            backgroundColor: (!modalMoverModulo.destinoDiscId || modalMoverModulo.modulosSelecionados.length === 0) ? '#444' : '#8E24AA',
                            color: '#FFF', cursor: (!modalMoverModulo.destinoDiscId || modalMoverModulo.modulosSelecionados.length === 0) ? 'not-allowed' : 'pointer',
                            fontWeight: 'bold'
                          }}
                        >
                          {modalMoverModulo.movendo ? 'Movendo...' : `Confirmar e Mover (${modalMoverModulo.modulosSelecionados.length})`}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {activeMenu === 'vincular' && (() => {
            const carreiraInfo = carreiras.find(c => c.id === selectedCarreira);
            const categoriaInfo = carreiraInfo ? categorias.find(c => c.id === (carreiraInfo.categoriaId || carreiraInfo.categoria_id)) : null;
            const isCatAdmin = categoriaInfo?.tipo_acesso === 'admin';

            const prepsFiltrados = preparatorios.filter(prep => {
              const matchBusca = !buscaPrepVinculo || prep.nome.toLowerCase().includes(buscaPrepVinculo.toLowerCase());
              const vinculado = isPrepVinculado(selectedCarreira, prep.id);
              const matchStatus = filtroStatusVinculo === 'todos' || (filtroStatusVinculo === 'vinculados' && vinculado) || (filtroStatusVinculo === 'nao_vinculados' && !vinculado);
              return matchBusca && matchStatus;
            });

            const totalVinculados = preparatorios.filter(p => isPrepVinculado(selectedCarreira, p.id)).length;

            const getCountAulasVinculadas = (carreiraId, prepId) => {
              const mods = vinculos[carreiraId]?.[prepId]?.modulos || {};
              return Object.values(mods).reduce((acc, m) => acc + Object.keys(m.aulas || {}).length, 0);
            };

            const getTotalAulasPrep = (prepId) => {
              const discs = getDisciplinasPorPrep(prepId);
              return discs.reduce((acc, d) => {
                const mods = getModulosPorDisciplina(d.id);
                return acc + mods.reduce((a, m) => a + getAulasPorModulo(m.id).length, 0);
              }, 0);
            };

            return (
            <div style={{ position: 'relative' }}>
              {/* TOAST NOTIFICATION */}
              {notificacaoVinculo && (
                <div style={{
                  position: 'fixed', top: '20px', right: '24px', zIndex: 99999,
                  backgroundColor: notificacaoVinculo.tipo === 'sucesso' ? '#1b4332' : '#5f1d1d',
                  border: `1px solid ${notificacaoVinculo.tipo === 'sucesso' ? '#4CAF50' : '#E50914'}`,
                  borderRadius: '10px', padding: '14px 20px', maxWidth: '420px',
                  color: '#FFF', fontSize: '14px', fontWeight: '500',
                  boxShadow: '0 8px 30px rgba(0,0,0,0.5)',
                  display: 'flex', alignItems: 'center', gap: '10px'
                }}>
                  <span style={{ fontSize: '18px' }}>{notificacaoVinculo.tipo === 'sucesso' ? '✅' : '❌'}</span>
                  <span>{notificacaoVinculo.texto}</span>
                  <button onClick={() => setNotificacaoVinculo(null)} style={{ marginLeft: 'auto', background: 'transparent', border: 'none', color: '#FFF', cursor: 'pointer', fontSize: '16px' }}>✕</button>
                </div>
              )}

              <h2 style={{color: '#fff', marginBottom: 20}}>Vincular Conteúdos às Carreiras</h2>

              {/* SELETOR DE CARREIRA */}
              <div style={styles.formCard}>
                <label style={{color: '#AAA', fontSize: '13px', marginBottom: '6px', display: 'block'}}>Selecione a Carreira para configurar seus vínculos:</label>
                <select style={{...styles.select, width: '100%', marginTop: '8px'}} value={selectedCarreira} onChange={e => { setSelectedCarreira(e.target.value); setBuscaPrepVinculo(''); setFiltroStatusVinculo('todos'); }}>
                  <option value="">-- Escolha uma Carreira --</option>
                  {carreiras.map(c => {
                    const catC = categorias.find(cat => cat.id === (c.categoriaId || c.categoria_id));
                    const label = catC?.tipo_acesso === 'admin' ? ' 🔴' : '';
                    return <option key={c.id} value={c.id}>{c.icone} {c.nome}{label}</option>;
                  })}
                </select>
              </div>

              {selectedCarreira && (
                <div>
                  {/* PAINEL DE DIAGNÓSTICO DA CARREIRA */}
                  <div style={{ backgroundColor: '#1a1a1a', border: '1px solid #333', borderRadius: '12px', padding: '16px 20px', marginBottom: '16px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                      {carreiraInfo?.capa && <img src={carreiraInfo.capa} alt="" style={{ width: '52px', height: '52px', borderRadius: '8px', objectFit: 'cover', border: '1px solid #444' }} />}
                      <div>
                        <div style={{ color: '#FFF', fontWeight: 'bold', fontSize: '16px' }}>{carreiraInfo?.icone} {carreiraInfo?.nome}</div>
                        <div style={{ color: '#888', fontSize: '12px', marginTop: '2px' }}>Categoria: {categoriaInfo?.nome || '—'}
                          <span style={{
                            marginLeft: '8px', padding: '2px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 'bold',
                            backgroundColor: isCatAdmin ? 'rgba(229,9,20,0.2)' : categoriaInfo?.tipo_acesso === 'premium' ? 'rgba(245,166,35,0.2)' : categoriaInfo?.tipo_acesso === 'medio' ? 'rgba(74,144,226,0.2)' : 'rgba(39,174,96,0.2)',
                            color: isCatAdmin ? '#E50914' : categoriaInfo?.tipo_acesso === 'premium' ? '#f5a623' : categoriaInfo?.tipo_acesso === 'medio' ? '#4a90e2' : '#27ae60',
                          }}>
                            {isCatAdmin ? '🔴 Admin' : categoriaInfo?.tipo_acesso === 'premium' ? '⭐ Premium' : categoriaInfo?.tipo_acesso === 'medio' ? '🔵 Médio' : categoriaInfo?.tipo_acesso === 'basico' ? '🟢 Básico' : '🌐 Livre'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <span style={{ color: '#AAA', fontSize: '12px' }}>📌 {totalVinculados}/{preparatorios.length} cursos vinculados</span>
                      <button style={{...styles.smallButton, backgroundColor: '#4CAF50', fontSize: '11px'}} onClick={() => vincularTodosPreps(selectedCarreira)} disabled={salvandoVinculoId === 'todos'}>
                        {salvandoVinculoId === 'todos' ? '⏳...' : '⚡ Vincular Tudo'}
                      </button>
                      <button style={{...styles.smallButton, backgroundColor: '#c62828', fontSize: '11px'}} onClick={() => desvincularTodosPreps(selectedCarreira)} disabled={salvandoVinculoId === 'todos'}>
                        🗑️ Limpar Tudo
                      </button>
                    </div>
                  </div>

                  {/* BANNER DE ALERTA: CATEGORIA ADMIN */}
                  {isCatAdmin && (
                    <div style={{ backgroundColor: 'rgba(229,9,20,0.12)', border: '1px solid rgba(229,9,20,0.5)', borderRadius: '10px', padding: '14px 18px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '22px' }}>⚠️</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ color: '#ff6b6b', fontWeight: 'bold', fontSize: '14px' }}>Categoria configurada como "Apenas Admin"</div>
                        <div style={{ color: '#aaa', fontSize: '12px', marginTop: '3px' }}>
                          Esta carreira pertence à categoria <strong style={{color:'#FFF'}}>"{categoriaInfo?.nome}"</strong> que está oculta para os alunos. 
                          Mesmo com vínculos ativos, os alunos <strong style={{color:'#E50914'}}>NÃO conseguem ver nem acessar</strong> nenhum curso desta carreira.
                        </div>
                      </div>
                      <button
                        style={{ ...styles.saveButton, backgroundColor: '#E50914', whiteSpace: 'nowrap', fontSize: '12px', padding: '8px 14px' }}
                        onClick={() => atualizarCategoriaParaLivre(categoriaInfo.id)}
                      >
                        🌐 Tornar Categoria Livre Agora
                      </button>
                    </div>
                  )}

                  {/* BUSCA E FILTRO DE CURSOS */}
                  <div style={{ display: 'flex', gap: '10px', marginBottom: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      placeholder="🔍 Buscar curso..."
                      value={buscaPrepVinculo}
                      onChange={e => setBuscaPrepVinculo(e.target.value)}
                      style={{ ...styles.input, flex: 1, minWidth: '200px', margin: 0 }}
                    />
                    <div style={{ display: 'flex', gap: '4px' }}>
                      {[['todos', 'Todos'], ['vinculados', 'Vinculados'], ['nao_vinculados', 'Não Vinculados']].map(([v, l]) => (
                        <button key={v} onClick={() => setFiltroStatusVinculo(v)} style={{
                          padding: '8px 14px', borderRadius: '8px', border: '1px solid',
                          fontSize: '12px', cursor: 'pointer', fontWeight: filtroStatusVinculo === v ? 'bold' : 'normal',
                          backgroundColor: filtroStatusVinculo === v ? '#E50914' : 'transparent',
                          borderColor: filtroStatusVinculo === v ? '#E50914' : '#444',
                          color: filtroStatusVinculo === v ? '#FFF' : '#AAA'
                        }}>{l}</button>
                      ))}
                    </div>
                  </div>

                  {/* LISTA DE CURSOS */}
                  <h3 style={{color: '#F5F5F5', marginBottom: '12px', fontSize: '15px'}}>
                    Cursos ({prepsFiltrados.length}{filtroStatusVinculo !== 'todos' ? ` de ${preparatorios.length}` : ''})
                  </h3>

                  {prepsFiltrados.map(prep => {
                    const vinculado = isPrepVinculado(selectedCarreira, prep.id);
                    const isExpanded = expandedPrepVinculo === prep.id;
                    const aulasVinc = getCountAulasVinculadas(selectedCarreira, prep.id);
                    const aulasTotal = getTotalAulasPrep(prep.id);
                    const isSalvando = salvandoVinculoId === prep.id;

                    let statusBadge = { label: '⚪ Não vinculado', color: '#666' };
                    if (vinculado && aulasVinc > 0 && aulasVinc >= aulasTotal && aulasTotal > 0) statusBadge = { label: `🟢 ${aulasVinc} aulas`, color: '#4CAF50' };
                    else if (vinculado && aulasVinc > 0) statusBadge = { label: `🟡 ${aulasVinc}/${aulasTotal} aulas`, color: '#f5a623' };
                    else if (vinculado) statusBadge = { label: '🔵 Vinculado', color: '#4a90e2' };

                    return (
                      <div key={prep.id} style={{...styles.vinculoPrepCard, border: vinculado ? '1px solid rgba(76,175,80,0.35)' : '1px solid #333'}}>
                        <div style={styles.vinculoPrepHeader}>
                          <div style={{display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', flex: 1}}>
                            <label style={styles.checkboxLabel}>
                              <input type="checkbox" checked={vinculado} onChange={() => togglePrepVinculo(selectedCarreira, prep.id)} style={{width: '18px', height: '18px', accentColor: '#4CAF50'}} />
                              <span style={styles.prepLogo}>{renderIcon(prep.logo)}</span>
                              <span style={styles.prepNome}>{prep.nome}</span>
                            </label>
                            <span style={{ fontSize: '11px', fontWeight: 'bold', color: statusBadge.color, padding: '2px 8px', borderRadius: '999px', border: `1px solid ${statusBadge.color}33` }}>
                              {isSalvando ? '⏳ Salvando...' : statusBadge.label}
                            </span>
                          </div>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            {!vinculado ? (
                              <button style={{...styles.smallButton, backgroundColor: '#4CAF50', fontSize: '11px'}} onClick={() => vincularPrepCompleto(selectedCarreira, prep.id)} disabled={isSalvando}>
                                {isSalvando ? '⏳...' : '⚡ Vincular Completo'}
                              </button>
                            ) : (
                              <>
                                <button style={{...styles.smallButton, backgroundColor: '#4CAF50', fontSize: '11px'}} onClick={(e) => { e.stopPropagation(); setSalvandoVinculoId(prep.id); selecionarTudoVinculo(selectedCarreira, prep.id); }} disabled={isSalvando}>
                                  {isSalvando ? '⏳...' : '☑️ Sel. Tudo'}
                                </button>
                                <button style={{...styles.smallButton, backgroundColor: '#c62828', fontSize: '11px'}} onClick={() => desvincularPrep(selectedCarreira, prep.id)} disabled={isSalvando}>
                                  🗑️ Desvincular
                                </button>
                                <button style={styles.expandButton} onClick={() => setExpandedPrepVinculo(isExpanded ? null : prep.id)}>
                                  {isExpanded ? '▼ Minimizar' : '▶ Ver Módulos'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {vinculado && isExpanded && (
                          <div style={styles.vinculoDetails}>
                            {/* FILTROS DOS MÓDULOS */}
                            <div style={{ display: 'flex', gap: '10px', marginBottom: '14px', flexWrap: 'wrap' }}>
                              <select
                                value={filtroDisciplinaVinculo}
                                onChange={e => { setFiltroDisciplinaVinculo(e.target.value); setExpandedDiscVinculo(null); }}
                                style={{ ...styles.select, flex: 1, minWidth: '180px' }}
                              >
                                <option value="">📚 Todas as Disciplinas</option>
                                {getDisciplinasPorPrep(prep.id).map(d => (
                                  <option key={d.id} value={d.id}>{d.icone} {d.nome}</option>
                                ))}
                              </select>
                              <input
                                placeholder="🔍 Buscar módulo..."
                                value={buscaModuloVinculo}
                                onChange={e => setBuscaModuloVinculo(e.target.value)}
                                style={{ ...styles.input, flex: 1, minWidth: '180px', margin: 0 }}
                              />
                              {(filtroDisciplinaVinculo || buscaModuloVinculo) && (
                                <button onClick={() => { setFiltroDisciplinaVinculo(''); setBuscaModuloVinculo(''); }} style={{ ...styles.smallButton, backgroundColor: '#555', whiteSpace: 'nowrap' }}>
                                  ✕ Limpar filtros
                                </button>
                              )}
                            </div>

                            {getDisciplinasPorPrep(prep.id)
                              .filter(disc => !filtroDisciplinaVinculo || disc.id === filtroDisciplinaVinculo)
                              .map(disc => {
                                const isDiscExp = expandedDiscVinculo === disc.id;
                                const modulosDaDisc = getModulosPorDisciplina(disc.id)
                                  .filter(mod => !buscaModuloVinculo || mod.nome.toLowerCase().includes(buscaModuloVinculo.toLowerCase()));

                                const totalAulasDis = modulosDaDisc.reduce((a, m) => a + getAulasPorModulo(m.id).length, 0);
                                const vinculadasDis = modulosDaDisc.reduce((a, m) => {
                                  const aulasDoMod = getAulasPorModulo(m.id);
                                  return a + aulasDoMod.filter(aula => isAulaVinculada(selectedCarreira, prep.id, m.id, aula.id)).length;
                                }, 0);

                                if (modulosDaDisc.length === 0) return null;
                                return (
                                  <div key={disc.id} style={styles.vinculoDisciplina}>
                                    <div style={styles.vinculoDisciplinaHeader} onClick={() => setExpandedDiscVinculo(isDiscExp ? null : disc.id)}>
                                      <span>{disc.icone} {disc.nome}</span>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <span style={{ fontSize: '11px', color: vinculadasDis === totalAulasDis && totalAulasDis > 0 ? '#4CAF50' : vinculadasDis > 0 ? '#f5a623' : '#888', fontWeight: vinculadasDis > 0 ? 'bold' : 'normal' }}>
                                          {vinculadasDis}/{totalAulasDis} aulas
                                        </span>
                                        <button
                                          style={{ ...styles.smallButton, backgroundColor: '#4CAF50', fontSize: '11px', padding: '4px 12px' }}
                                          onClick={e => { e.stopPropagation(); selecionarDisciplinaVinculo(selectedCarreira, prep.id, disc.id); }}
                                        >
                                          ☑️ Sel. Disciplina
                                        </button>
                                        <span>{isDiscExp ? '▼' : '▶'}</span>
                                      </div>
                                    </div>
                                    
                                    {isDiscExp && (
                                      <div style={styles.vinculoModulos}>
                                        {modulosDaDisc.map(mod => {
                                          const modVinc = isModuloVinculado(selectedCarreira, prep.id, mod.id);
                                          const aulasDoMod = getAulasPorModulo(mod.id);
                                          const aulasSelMod = aulasDoMod.filter(a => isAulaVinculada(selectedCarreira, prep.id, mod.id, a.id)).length;
                                          return (
                                            <div key={mod.id} style={styles.vinculoModulo}>
                                              <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px'}}>
                                                <label style={styles.checkboxLabel}>
                                                  <input type="checkbox" checked={modVinc} onChange={() => toggleModuloVinculo(selectedCarreira, prep.id, mod.id)} />
                                                  <span style={{color: '#FFF', fontWeight: 'bold'}}>Módulo: {mod.nome}</span>
                                                  <span style={{ color: aulasSelMod > 0 ? '#4CAF50' : '#888', fontSize: '11px', marginLeft: '6px', fontWeight: aulasSelMod > 0 ? 'bold' : 'normal' }}>
                                                    ({aulasSelMod}/{aulasDoMod.length} aulas{aulasSelMod === aulasDoMod.length && aulasDoMod.length > 0 ? ' - todas' : ''})
                                                  </span>
                                                </label>
                                                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                                  {modVinc && (
                                                    <button
                                                      style={{...styles.smallButton, backgroundColor: '#2196F3', fontSize: '11px', padding: '4px 10px'}}
                                                      onClick={(e) => { e.stopPropagation(); selecionarModuloVinculo(selectedCarreira, prep.id, mod.id); }}
                                                    >
                                                      ☑️ Sel. Módulo
                                                    </button>
                                                  )}
                                                  {modVinc && (
                                                    <button
                                                      style={{...styles.smallButton, backgroundColor: expandedModuloAulas[mod.id] ? '#555' : '#333', fontSize: '11px', padding: '4px 10px'}}
                                                      onClick={(e) => { e.stopPropagation(); toggleModuloAulasExpand(mod.id); }}
                                                    >
                                                      {expandedModuloAulas[mod.id] ? '▼ Minimizar' : '▶ Ver Aulas'}
                                                    </button>
                                                  )}
                                                </div>
                                              </div>
                                              
                                              {modVinc && expandedModuloAulas[mod.id] && (
                                                <div style={styles.vinculoAulas}>
                                                  {aulasDoMod.map(aula => (
                                                    <label key={aula.id} style={styles.checkboxLabelAula}>
                                                      <input type="checkbox" checked={isAulaVinculada(selectedCarreira, prep.id, mod.id, aula.id)} onChange={() => toggleAulaVinculo(selectedCarreira, prep.id, mod.id, aula.id)} />
                                                      <span style={{color: '#CCC', fontSize: '13px'}}>{aula.titulo} ({aula.duracao})</span>
                                                    </label>
                                                  ))}
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {prepsFiltrados.length === 0 && (
                    <div style={{ color: '#666', textAlign: 'center', padding: '40px', fontSize: '14px' }}>
                      Nenhum curso encontrado com os filtros aplicados.
                    </div>
                  )}
                </div>
              )}
            </div>
            );
          })()}


          {/* Modal global de edição de preparatório */}
          {editandoPreparatorio && (
            <div style={{
              position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
              backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 9999,
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <div style={{...styles.formCard, width: '420px', padding: '28px'}}>
                <h3 style={{color: '#FFF', marginBottom: '20px', fontSize: '18px'}}>✏️ Editar Curso</h3>
                <div style={{display: 'flex', flexDirection: 'column', gap: '14px'}}>
                  <div>
                    <label style={{color: '#AAA', fontSize: '12px', display: 'block', marginBottom: '6px'}}>Nome do Curso</label>
                    <input style={{...styles.input, width: '100%', boxSizing: 'border-box'}} placeholder="Nome" value={editandoPreparatorio.nome || ''} onChange={e => setEditandoPreparatorio({...editandoPreparatorio, nome: e.target.value})} />
                  </div>
                  <div>
                    <label style={{color: '#90CAF9', fontSize: '13px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px'}}>
                      🖼️ Capa do Curso (Destaque Visual)
                    </label>
                    <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
                      <div style={{display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap'}}>
                        <label style={{
                          backgroundColor: '#2e7d32', color: '#FFF', padding: '10px 16px',
                          borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold',
                          display: 'inline-flex', alignItems: 'center', gap: '6px', boxShadow: '0 2px 8px rgba(46,125,50,0.4)',
                          transition: 'all 0.15s'
                        }}>
                          🖥️ Enviar do Computador (Desktop)
                          <input type="file" style={{display: 'none'}} accept="image/*" onChange={(e) => handleFileUpload(e, 'edit')} />
                        </label>
                        <span style={{ color: '#777', fontSize: '11px' }}>ou URL / Emoji:</span>
                        <input
                          style={{...styles.input, flex: 1, minWidth: '160px'}}
                          placeholder="https://... ou emoji 📚"
                          value={editandoPreparatorio.logo || ''}
                          onChange={e => setEditandoPreparatorio({...editandoPreparatorio, logo: e.target.value})}
                        />
                        {editandoPreparatorio.logo && (
                          <button
                            type="button"
                            onClick={() => setEditandoPreparatorio({ ...editandoPreparatorio, logo: '' })}
                            style={{ background: 'transparent', border: '1px solid #c62828', color: '#ff6b6b', padding: '6px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '11px' }}
                            title="Remover Capa"
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      {/* PREVIEW DA CAPA NO MODAL DE EDIÇÃO */}
                      {editandoPreparatorio.logo && (typeof editandoPreparatorio.logo === 'string') && (editandoPreparatorio.logo.startsWith('http') || editandoPreparatorio.logo.startsWith('data:')) ? (
                        <div style={{ marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <span style={{ color: '#AAA', fontSize: '11px' }}>Prévia da Capa (como aparecerá no card do aluno):</span>
                          <div style={{ width: '100%', height: '140px', borderRadius: '10px', overflow: 'hidden', border: '1px solid #444', position: 'relative', boxShadow: '0 4px 12px rgba(0,0,0,0.4)' }}>
                            <img
                              src={editandoPreparatorio.logo}
                              alt="preview da capa"
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          </div>
                        </div>
                      ) : (
                        editandoPreparatorio.logo && (
                          <div style={{ fontSize: '28px', marginTop: '4px' }}>{editandoPreparatorio.logo}</div>
                        )
                      )}
                    </div>
                  </div>
                  <div>
                    <label style={{color: '#AAA', fontSize: '12px', display: 'block', marginBottom: '6px'}}>Cor do Card</label>
                    <input style={{...styles.input, height: '44px', padding: '4px', cursor: 'pointer'}} type="color" value={editandoPreparatorio.cor || '#1a237e'} onChange={e => setEditandoPreparatorio({...editandoPreparatorio, cor: e.target.value})} />
                  </div>

                  {/* === CONTROLE DE BADGE DE ATUALIZAÇÃO === */}
                  <div style={{ borderTop: '1px solid #333', paddingTop: '14px' }}>
                    <label style={{ color: '#FFD700', fontSize: '13px', fontWeight: 'bold', display: 'block', marginBottom: '10px' }}>🔔 Badge de Atualização</label>
                    {editandoPreparatorio.atualizado ? (
                      <div style={{ backgroundColor: 'rgba(255,215,0,0.08)', border: '1px solid rgba(255,215,0,0.3)', borderRadius: '8px', padding: '10px 12px', marginBottom: '10px' }}>
                        <div style={{ color: '#FFD700', fontSize: '12px', marginBottom: '6px' }}>✅ Badge ativo — alunas estão sendo notificadas</div>
                        {editandoPreparatorio.data_atualizacao && (
                          <div style={{ color: '#888', fontSize: '11px' }}>Desde: {new Date(editandoPreparatorio.data_atualizacao).toLocaleString('pt-BR')}</div>
                        )}
                      </div>
                    ) : (
                      <div style={{ marginBottom: '10px' }}>
                        <div style={{ color: '#666', fontSize: '12px', marginBottom: '8px' }}>Nenhum badge ativo no momento.</div>
                        <button 
                          style={{...styles.addButton, width: '100%', padding: '6px', fontSize: '12px', backgroundColor: 'transparent', border: '1px solid #FFD700', color: '#FFD700'}}
                          onClick={() => setEditandoPreparatorio({...editandoPreparatorio, atualizado: true, data_atualizacao: new Date().toISOString()})}
                        >
                          ✨ Ativar Badge Manualmente
                        </button>
                      </div>
                    )}
                    <div>
                      <label style={{ color: '#AAA', fontSize: '12px', display: 'block', marginBottom: '4px' }}>Descrição da atualização</label>
                      <input
                        style={{ ...styles.input, width: '100%', boxSizing: 'border-box', fontSize: '13px' }}
                        placeholder="Ex: Novas aulas de Interpretação de Texto"
                        value={editandoPreparatorio.descricao_atualizacao || ''}
                        onChange={e => setEditandoPreparatorio({ ...editandoPreparatorio, descricao_atualizacao: e.target.value })}
                      />
                    </div>
                    {editandoPreparatorio.atualizado && (
                      <button
                        style={{ ...styles.deleteButton, width: '100%', marginTop: '8px', fontSize: '12px', padding: '8px' }}
                        onClick={() => removerBadgePrep(editandoPreparatorio.id)}
                      >
                        🗑️ Remover Badge (notificação já vista)
                      </button>
                    )}
                  </div>
                  {/* ======================================= */}

                  <div style={{display: 'flex', gap: '10px', marginTop: '4px'}}>
                    <button style={{...styles.addButton, flex: 1, padding: '12px'}} onClick={saveEditPreparatorio}>✅ Salvar</button>
                    <button style={{...styles.deleteButton, flex: 1, padding: '12px'}} onClick={cancelEditPreparatorio}>❌ Cancelar</button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeMenu === 'documentos' && (
            <div>
              <h2 style={{color: '#fff', marginBottom: 20}}>Gerenciar Documentos Complementares</h2>
              
              <div style={styles.formCard}>
                <h3 style={{color: '#FFF', marginBottom: '15px'}}>➕ Adicionar Novo Documento</h3>
                <div style={{display: 'flex', flexDirection: 'column', gap: '12px'}}>
                  <input style={styles.input} placeholder="Título do Documento" value={novoDocumento.titulo} onChange={e => setNovoDocumento({...novoDocumento, titulo: e.target.value})} />
                  <input style={styles.input} placeholder="Descrição curta" value={novoDocumento.descricao} onChange={e => setNovoDocumento({...novoDocumento, descricao: e.target.value})} />
                  <div style={{display: 'flex', gap: '10px'}}>
                    <select style={{...styles.select, flex: 1}} value={novoDocumento.categoria} onChange={e => setNovoDocumento({...novoDocumento, categoria: e.target.value})}>
                      <option value="PDF">PDF</option>
                      <option value="Simulado">Simulado</option>
                      <option value="Apostila">Apostila</option>
                      <option value="Edital">Edital</option>
                      <option value="Outros">Outros</option>
                    </select>
                    <select style={{...styles.select, flex: 1}} value={novoDocumento.fonte || 'Avulso'} onChange={e => setNovoDocumento({...novoDocumento, fonte: e.target.value, disciplina: ''})}>
                      <option value="Avulso">Avulso (Independente)</option>
                      {preparatorios.map(p => (
                        <option key={p.id} value={p.nome}>{p.nome}</option>
                      ))}
                    </select>
                  </div>

                  {/* Select de Disciplina — aparece apenas quando um preparatório for selecionado */}
                  {novoDocumento.fonte && novoDocumento.fonte !== 'Avulso' && (() => {
                    const prepSelecionado = preparatorios.find(p => p.nome === novoDocumento.fonte);
                    const disciplinasDoPrep = prepSelecionado
                      ? disciplinas.filter(d => (d.preparatorioId || d.preparatorio_id) === prepSelecionado.id)
                      : [];
                    if (disciplinasDoPrep.length === 0) return null;
                    return (
                      <select
                        style={{...styles.select, width: '100%'}}
                        value={novoDocumento.disciplina || ''}
                        onChange={e => setNovoDocumento({...novoDocumento, disciplina: e.target.value})}
                      >
                        <option value="">📂 Selecionar Disciplina (opcional)</option>
                        {disciplinasDoPrep.map(d => (
                          <option key={d.id} value={d.nome}>{d.icone ? `${d.icone} ` : ''}{d.nome}</option>
                        ))}
                      </select>
                    );
                  })()}

                  <div style={{display: 'flex', gap: '10px'}}>
                    <div style={{flex: 2, display: 'flex', gap: '8px'}}>
                      <input style={{...styles.input, flex: 1}} placeholder="URL ou Upload ->" value={novoDocumento.url} onChange={e => setNovoDocumento({...novoDocumento, url: e.target.value})} />
                      <label style={{...styles.addButton, padding: '10px 14px', fontSize: '12px', whiteSpace: 'nowrap', cursor: 'pointer', display: 'flex', alignItems: 'center', backgroundColor: '#4CAF50'}}>
                        📁 Desktop
                        <input 
                          type="file" 
                          style={{display: 'none'}} 
                          accept=".pdf,.doc,.docx,.png,.jpg" 
                          onChange={async (e) => {
                            const file = e.target.files[0];
                            if (!file) return;
                            
                            const fileExt = file.name.split('.').pop();
                            const fileName = `${Math.random()}.${fileExt}`;
                            const filePath = `${fileName}`;

                            const { data, error } = await supabase.storage
                              .from('documentos')
                              .upload(filePath, file);

                            if (error) {
                              alert('Erro no upload: ' + error.message);
                            } else {
                              const { data: { publicUrl } } = supabase.storage
                                .from('documentos')
                                .getPublicUrl(filePath);
                              setNovoDocumento({...novoDocumento, url: publicUrl});
                              alert('✅ Arquivo carregado com sucesso!');
                            }
                          }} 
                        />
                      </label>
                    </div>
                  </div>
                  <button style={styles.addButton} onClick={async () => {
                    if(!novoDocumento.titulo || !novoDocumento.url) return alert('Preencha título e selecione um arquivo');
                    
                    const prefixo = novoDocumento.fonte && novoDocumento.fonte !== 'Avulso' ? `[${novoDocumento.fonte}] ` : '';
                    const documentoComPrefixo = {
                      titulo: `${prefixo}${novoDocumento.titulo}`,
                      descricao: novoDocumento.descricao,
                      categoria: novoDocumento.categoria,
                      url: novoDocumento.url
                    };
                    // Adiciona disciplina apenas se foi preenchida
                    if (novoDocumento.disciplina) {
                      documentoComPrefixo.disciplina = novoDocumento.disciplina;
                    }

                    let { error } = await supabase.from('documentos').insert([documentoComPrefixo]);
                    // Se falhar (ex: coluna nao existe), tenta sem o campo disciplina
                    if (error && novoDocumento.disciplina) {
                      const docSemDisc = { titulo: documentoComPrefixo.titulo, descricao: documentoComPrefixo.descricao, categoria: documentoComPrefixo.categoria, url: documentoComPrefixo.url };
                      const res2 = await supabase.from('documentos').insert([docSemDisc]);
                      error = res2.error;
                    }
                    if(!error) {
                      const { data } = await supabase.from('documentos').select('*').order('created_at', { ascending: false });
                      setDocumentos(data || []);

                      // Se estiver vinculado a um preparatório, marca o preparatório como atualizado também (igual às aulas!)
                      try {
                        if (novoDocumento.fonte && novoDocumento.fonte !== 'Avulso') {
                          const prepVinculado = preparatorios.find(p => p.nome === novoDocumento.fonte || p.id === novoDocumento.fonte);
                          if (prepVinculado) {
                            const desc = `Novo material: ${novoDocumento.titulo}`;
                            await supabase.from('preparatorios').update({
                              atualizado: true,
                              data_atualizacao: new Date().toISOString(),
                              descricao_atualizacao: desc
                            }).eq('id', prepVinculado.id);

                            setPreparatorios(prev => prev.map(p =>
                              p.id === prepVinculado.id
                                ? { ...p, atualizado: true, data_atualizacao: new Date().toISOString(), descricao_atualizacao: desc }
                                : p
                            ));
                          }
                        }
                      } catch (e) {
                        console.warn('Erro ao atualizar preparatório vinculado ao documento:', e);
                      }

                      setNovoDocumento({ titulo: '', descricao: '', categoria: 'Simulado', url: '', fonte: 'Avulso', disciplina: '' });
                      alert('✅ Documento adicionado à Central! Os alunos foram notificados no sino 🔔');
                    }
                  }}>
                    Adicionar à Central
                  </button>
                </div>
              </div>

              <div style={{display: 'flex', flexDirection: 'column', gap: '12px'}}>
                {documentos.map(doc => {
                  let exibicaoFonte = 'Avulso';
                  let tituloLimpo = doc.titulo;
                  if (doc.titulo.startsWith('[') && doc.titulo.includes('] ')) {
                    const parts = doc.titulo.split('] ');
                    exibicaoFonte = parts[0].replace('[', '').trim();
                    tituloLimpo = parts.slice(1).join('] ').trim();
                  }

                  return (
                    <div key={doc.id} style={styles.item}>
                      {editandoDocumento?.id === doc.id ? (
                        <div style={styles.editForm}>
                          <input style={{...styles.input, flex: 1}} value={editandoDocumento.titulo_limpo || ''} onChange={e => setEditandoDocumento({...editandoDocumento, titulo_limpo: e.target.value})} />
                          <select style={styles.select} value={editandoDocumento.categoria} onChange={e => setEditandoDocumento({...editandoDocumento, categoria: e.target.value})}>
                            <option value="PDF">PDF</option>
                            <option value="Simulado">Simulado</option>
                            <option value="Apostila">Apostila</option>
                            <option value="Edital">Edital</option>
                            <option value="Outros">Outros</option>
                          </select>
                          <select style={styles.select} value={editandoDocumento.fonte || 'Avulso'} onChange={e => setEditandoDocumento({...editandoDocumento, fonte: e.target.value, disciplina: ''})}>
                            <option value="Avulso">Avulso</option>
                            {preparatorios.map(p => (
                              <option key={p.id} value={p.nome}>{p.nome}</option>
                            ))}
                          </select>
                          {/* Select de Disciplina no modo edição */}
                          {editandoDocumento.fonte && editandoDocumento.fonte !== 'Avulso' && (() => {
                            const prepSel = preparatorios.find(p => p.nome === editandoDocumento.fonte);
                            const discsEdit = prepSel ? disciplinas.filter(d => (d.preparatorioId || d.preparatorio_id) === prepSel.id) : [];
                            if (discsEdit.length === 0) return null;
                            return (
                              <select style={styles.select} value={editandoDocumento.disciplina || ''} onChange={e => setEditandoDocumento({...editandoDocumento, disciplina: e.target.value})}>
                                <option value="">📂 Disciplina (opcional)</option>
                                {discsEdit.map(d => (
                                  <option key={d.id} value={d.nome}>{d.icone ? `${d.icone} ` : ''}{d.nome}</option>
                                ))}
                              </select>
                            );
                          })()}
                          <button style={styles.saveButtonSmall} onClick={async () => {
                             const prefixo = editandoDocumento.fonte && editandoDocumento.fonte !== 'Avulso' ? `[${editandoDocumento.fonte}] ` : '';
                             const docAtualizado = {
                               titulo: `${prefixo}${editandoDocumento.titulo_limpo}`,
                               descricao: editandoDocumento.descricao || '',
                               categoria: editandoDocumento.categoria || 'PDF',
                               url: editandoDocumento.url || '',
                               disciplina: editandoDocumento.disciplina || null
                             };
                             const { error } = await supabase.from('documentos').update(docAtualizado).eq('id', doc.id);
                             if(!error) {
                               const updatedDocs = documentos.map(d => d.id === doc.id ? { ...doc, ...docAtualizado } : d);
                               setDocumentos(updatedDocs);
                               setEditandoDocumento(null);
                             } else {
                               console.error('Erro ao salvar documento:', error);
                               alert('Erro ao salvar: ' + error.message);
                             }
                          }}>Salvar</button>
                          <button style={styles.cancelButtonSmall} onClick={() => setEditandoDocumento(null)}>Cancelar</button>
                        </div>
                      ) : (
                        <>
                          <div style={{display: 'flex', alignItems: 'center', gap: '15px'}}>
                            <span style={{fontSize: '24px'}}>{doc.categoria === 'PDF' ? '📄' : doc.categoria === 'Simulado' ? '📝' : doc.categoria === 'Apostila' ? '📚' : doc.categoria === 'Edital' ? '⚖️' : '📎'}</span>
                            <div>
                              <div style={{fontWeight: 'bold', color: '#FFF'}}>
                                {tituloLimpo}
                                <span style={{
                                  fontSize: '11px', 
                                  padding: '2px 8px', 
                                  borderRadius: '4px', 
                                  backgroundColor: exibicaoFonte === 'Avulso' ? '#37474f' : '#7e22ce', 
                                  marginLeft: '8px',
                                  fontWeight: 'normal',
                                  color: '#FFF'
                                }}>
                                  {exibicaoFonte}
                                </span>
                              </div>
                              <div style={{fontSize: '12px', color: '#888'}}>{doc.categoria}{doc.disciplina ? ` • 📂 ${doc.disciplina}` : ''} • {doc.descricao}</div>
                            </div>
                          </div>
                          <div style={styles.actionButtons}>
                            <button style={styles.editButtonSmall} onClick={() => {
                              let fonte = 'Avulso';
                              let titulo_limpo = doc.titulo;
                              if (doc.titulo.startsWith('[') && doc.titulo.includes('] ')) {
                                const parts = doc.titulo.split('] ');
                                fonte = parts[0].replace('[', '').trim();
                                titulo_limpo = parts.slice(1).join('] ').trim();
                              }
                              setEditandoDocumento({ ...doc, titulo_limpo, fonte });
                            }}>Editar</button>
                            <button style={styles.deleteButton} onClick={async () => {
                              if(window.confirm('Excluir este documento?')) {
                                const { error } = await supabase.from('documentos').delete().eq('id', doc.id);
                                if(!error) setDocumentos(documentos.filter(d => d.id !== doc.id));
                              }
                            }}>Excluir</button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeMenu === 'usuarios' && (() => {
            const busca = (buscaUsuario || '').toLowerCase().trim();
            const usuariosFiltrados = usuarios.filter(u => {
              if (!busca) return true;
              const matchEmail = (u.email || '').toLowerCase().includes(busca);
              const matchNome = (u.nome || u.display_name || '').toLowerCase().includes(busca);
              return matchEmail || matchNome;
            });

            const getStatusUsuario = (u) => {
              const agora = new Date();
              const dataExp = u.data_expiracao ? new Date(u.data_expiracao) : null;
              const isExpirado = dataExp && dataExp < agora;
              const plano = String(u.plano || 'basico').toLowerCase();
              const qtdCursos = Array.isArray(u.preparatorios_liberados) ? u.preparatorios_liberados.length : 0;

              if (isExpirado) {
                const diffMin = Math.round((agora - dataExp) / (1000 * 60));
                const tempoExpStr = diffMin < 60 ? `${diffMin}m` : `${Math.max(1, Math.floor(diffMin / 1440))}d`;
                return {
                  label: `🔴 Expirado há ${tempoExpStr}`,
                  sublabel: `venceu às ${dataExp.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} (${dataExp.toLocaleDateString('pt-BR')})`,
                  bg: 'rgba(229, 9, 20, 0.15)',
                  color: '#ff4d4f',
                  border: 'rgba(229, 9, 20, 0.4)'
                };
              }

              const diffMin = dataExp ? Math.round((dataExp - agora) / (1000 * 60)) : null;
              const diasRestantes = dataExp ? Math.ceil((dataExp - agora) / (1000 * 60 * 60 * 24)) : null;
              const tempoRestanteStr = diffMin !== null ? (diffMin < 60 ? `${diffMin}min restantes` : `${diasRestantes}d restantes`) : '';
              const dataExpStr = diffMin !== null 
                ? (diffMin < 60 
                    ? `até às ${dataExp.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` 
                    : `até ${dataExp.toLocaleDateString('pt-BR')}`)
                : '';

              if (plano === 'premium') {
                if (!dataExp) {
                  return {
                    label: '🟢 ⭐ Premium Vitalício',
                    sublabel: 'Acesso total ilimitado a todos os cursos',
                    bg: 'rgba(76, 175, 80, 0.15)',
                    color: '#4CAF50',
                    border: 'rgba(76, 175, 80, 0.4)'
                  };
                } else {
                  return {
                    label: `🟢 ⭐ Premium (${tempoRestanteStr})`,
                    sublabel: dataExpStr,
                    bg: 'rgba(76, 175, 80, 0.15)',
                    color: '#4CAF50',
                    border: 'rgba(76, 175, 80, 0.4)'
                  };
                }
              }

              if (plano === 'medio') {
                if (!dataExp) {
                  return {
                    label: `🔵 🥈 Médio (${qtdCursos} cursos)`,
                    sublabel: 'Acesso aos cursos liberados',
                    bg: 'rgba(33, 150, 243, 0.15)',
                    color: '#2196F3',
                    border: 'rgba(33, 150, 243, 0.4)'
                  };
                } else {
                  return {
                    label: `🔵 🥈 Médio (${tempoRestanteStr})`,
                    sublabel: `${qtdCursos} cursos ${dataExpStr}`,
                    bg: 'rgba(33, 150, 243, 0.15)',
                    color: '#2196F3',
                    border: 'rgba(33, 150, 243, 0.4)'
                  };
                }
              }

              // Básico
              if (qtdCursos > 0) {
                return {
                  label: `🟡 🔒 Básico (${qtdCursos} cursos liberados)`,
                  sublabel: 'Acesso individual aos cursos liberados',
                  bg: 'rgba(255, 152, 0, 0.15)',
                  color: '#FF9800',
                  border: 'rgba(255, 152, 0, 0.4)'
                };
              }

              return {
                label: '⚪ 🔒 Básico (Gratuito)',
                sublabel: 'Sem plano ativo',
                bg: 'rgba(255, 255, 255, 0.05)',
                color: '#AAA',
                border: 'rgba(255, 255, 255, 0.1)'
              };
            };

            return (
            <div>
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: '12px'}}>
                <div>
                  <h2 style={{color: '#fff', margin: 0}}>Gerenciar Usuários</h2>
                  <span style={{color: '#888', fontSize: '13px'}}>Total de {usuariosFiltrados.length} usuário(s) encontrados</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  {/* Seletor de Regra de Sessão Simultânea */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#111', padding: '6px 12px', borderRadius: '8px', border: '1px solid #333' }}>
                    <span style={{ fontSize: '12px', color: '#AAA' }}>Regra de Sessões:</span>
                    <select
                      value={regraSessaoGlobal}
                      onChange={(e) => {
                        const novaRegra = e.target.value;
                        setRegraSessaoGlobal(novaRegra);
                        localStorage.setItem('papirando_sessao_regra', novaRegra);
                      }}
                      style={{
                        backgroundColor: '#222', color: '#FFF', border: '1px solid #444',
                        padding: '4px 8px', borderRadius: '6px', fontSize: '12px', outline: 'none', cursor: 'pointer'
                      }}
                    >
                      <option value="monitorar">1. Apenas Monitorar (Não derruba)</option>
                      <option value="derrubar_anterior">2. Derrubar sessão anterior (Estilo Netflix)</option>
                      <option value="limite_1">3. Bloquear se exceder 1 aparelho</option>
                      <option value="limite_2">4. Bloquear se exceder 2 aparelhos</option>
                    </select>
                  </div>

                  <input
                    type="text"
                    placeholder="🔍 Buscar por e-mail ou nome..."
                    value={buscaUsuario}
                    onChange={(e) => setBuscaUsuario(e.target.value)}
                    style={{
                      padding: '10px 16px',
                      borderRadius: '8px',
                      border: '1px solid #444',
                      backgroundColor: '#111',
                      color: '#FFF',
                      width: '280px',
                      outline: 'none',
                      fontSize: '14px'
                    }}
                  />
                </div>
              </div>
              {carregandoUsuarios ? (
                <div style={{color: '#AAA'}}>Carregando usuários...</div>
              ) : (
                <div style={{overflowX: 'auto', backgroundColor: '#1A1A1A', borderRadius: '12px', padding: '16px'}}>
                  <table style={{width: '100%', borderCollapse: 'collapse', color: '#FFF'}}>
                    <thead>
                      <tr style={{borderBottom: '1px solid #333', textAlign: 'left'}}>
                        <th style={{padding: '12px', color: '#AAA', fontWeight: '500'}}>Aluno</th>
                        <th style={{padding: '12px', color: '#AAA', fontWeight: '500'}}>Status do Acesso</th>
                        <th style={{padding: '12px', color: '#AAA', fontWeight: '500'}}>Validade do Acesso</th>
                        <th style={{padding: '12px', color: '#AAA', fontWeight: '500'}}>Abas Extras</th>
                        <th style={{padding: '12px', color: '#AAA', fontWeight: '500'}}>Cursos & Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usuariosFiltrados.length === 0 ? (
                        <tr>
                          <td colSpan="5" style={{padding: '20px', textAlign: 'center', color: '#888'}}>
                            Nenhum usuário encontrado.
                          </td>
                        </tr>
                      ) : usuariosFiltrados.map(u => {
                        const status = getStatusUsuario(u);
                        const qtdCursos = Array.isArray(u.preparatorios_liberados) ? u.preparatorios_liberados.length : 0;
                        return (
                        <tr key={u.id} style={{borderBottom: '1px solid #2a2a2a', transition: 'background 0.2s'}}>
                          {/* ALUNO */}
                          <td style={{padding: '16px 12px'}}>
                            <div style={{display: 'flex', flexDirection: 'column'}}>
                              <span style={{fontWeight: '600', fontSize: '14px'}}>{u.email}</span>
                              {(u.nome || u.display_name) && (
                                <span style={{color: '#90CAF9', fontSize: '13px', marginTop: '2px'}}>👤 {u.nome || u.display_name}</span>
                              )}
                              <span style={{color: '#666', fontSize: '11px', marginTop: '4px'}}>
                                Cadastro: {new Date(u.created_at).toLocaleDateString('pt-BR')}
                              </span>

                              {/* INDICADOR DE SESSÕES SIMULTÂNEAS EM TEMPO REAL */}
                              {(() => {
                                const sessoes = sessoesAtivasPorUsuario[u.id] || [];
                                const total = sessoes.length;
                                if (total === 0) return null;
                                const alertaMultiplo = total > 1;
                                return (
                                  <div style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '6px',
                                    marginTop: '6px', padding: '3px 8px', borderRadius: '6px',
                                    backgroundColor: alertaMultiplo ? 'rgba(244,67,54,0.15)' : 'rgba(76,175,80,0.15)',
                                    border: `1px solid ${alertaMultiplo ? '#F44336' : '#4CAF50'}`,
                                    width: 'fit-content'
                                  }}>
                                    <span style={{
                                      width: '7px', height: '7px', borderRadius: '50%',
                                      backgroundColor: alertaMultiplo ? '#F44336' : '#4CAF50',
                                      display: 'inline-block'
                                    }} />
                                    <span style={{
                                      fontSize: '11px', fontWeight: 'bold',
                                      color: alertaMultiplo ? '#EF5350' : '#81C784'
                                    }}>
                                      {total === 1 ? '1 dispositivo online' : `⚠️ ${total} dispositivos conectados`}
                                    </span>
                                  </div>
                                );
                              })()}
                            </div>
                          </td>
                          
                          {/* STATUS DO ACESSO */}
                          <td style={{padding: '16px 12px'}}>
                            <div style={{display: 'flex', flexDirection: 'column', gap: '6px'}}>
                              <div style={{
                                padding: '6px 12px', borderRadius: '8px', width: 'fit-content',
                                backgroundColor: status.bg, border: `1px solid ${status.border}`
                              }}>
                                <div style={{ color: status.color, fontWeight: 'bold', fontSize: '12px' }}>
                                  {status.label}
                                </div>
                                <div style={{ color: '#AAA', fontSize: '10px', marginTop: '2px' }}>
                                  {status.sublabel}
                                </div>
                              </div>
                              <div style={{display: 'flex', gap: '4px', marginTop: '4px'}}>
                                <button title="Mudar para Premium" style={{...styles.smallButton, backgroundColor: u.plano === 'premium' ? '#4CAF50' : '#222', border: '1px solid #4CAF50', color: '#FFF', padding: '3px 8px', fontSize: '10px'}} onClick={() => atualizarPlano(u.id, 'premium')}>⭐ Premium</button>
                                <button title="Mudar para Médio" style={{...styles.smallButton, backgroundColor: u.plano === 'medio' ? '#2196F3' : '#222', border: '1px solid #2196F3', color: '#FFF', padding: '3px 8px', fontSize: '10px'}} onClick={() => atualizarPlano(u.id, 'medio')}>🥈 Médio</button>
                                <button title="Mudar para Básico" style={{...styles.smallButton, backgroundColor: u.plano === 'basico' ? '#FF9800' : '#222', border: '1px solid #FF9800', color: '#FFF', padding: '3px 8px', fontSize: '10px'}} onClick={() => atualizarPlano(u.id, 'basico')}>🔒 Básico</button>
                              </div>
                            </div>
                          </td>

                          {/* VALIDADE DO ACESSO */}
                          <td style={{padding: '16px 12px'}}>
                            <div style={{display: 'flex', flexDirection: 'column', gap: '6px', maxWidth: '300px'}}>
                              <div style={{display: 'flex', gap: '4px', flexWrap: 'wrap'}}>
                                <button 
                                  onClick={() => atualizarExpiracao(u.id, 30, 'minutos')} 
                                  style={{
                                    ...styles.smallButton, 
                                    fontSize: '10px', 
                                    padding: '3px 8px', 
                                    backgroundColor: 'rgba(255, 152, 0, 0.25)', 
                                    border: '1px solid #FF9800', 
                                    color: '#FFB74D',
                                    fontWeight: 'bold'
                                  }}
                                  title="Liberar 30 minutos de teste para o aluno conhecer a plataforma"
                                >
                                  ⏱️ 30 min (teste)
                                </button>
                                <button onClick={() => atualizarExpiracao(u.id, 30)} style={{...styles.smallButton, fontSize: '10px', padding: '3px 7px', backgroundColor: '#222', border: '1px solid #444'}}>30 dias (1 mês)</button>
                                <button onClick={() => atualizarExpiracao(u.id, 90)} style={{...styles.smallButton, fontSize: '10px', padding: '3px 7px', backgroundColor: '#222', border: '1px solid #444'}}>90 dias (3 meses)</button>
                                <button onClick={() => atualizarExpiracao(u.id, 180)} style={{...styles.smallButton, fontSize: '10px', padding: '3px 7px', backgroundColor: '#222', border: '1px solid #444'}}>180 dias (6 meses)</button>
                                <button onClick={() => atualizarExpiracao(u.id, 365)} style={{...styles.smallButton, fontSize: '10px', padding: '3px 7px', backgroundColor: '#222', border: '1px solid #444'}}>1 ano</button>
                                <button onClick={() => atualizarExpiracao(u.id, null)} style={{...styles.smallButton, fontSize: '10px', padding: '3px 7px', backgroundColor: '#FFD700', color: '#000', fontWeight: 'bold'}}>∞ Vitalício</button>
                                <button 
                                  onClick={() => {
                                    if(window.confirm(`Deseja realmente BLOQUEAR o acesso de ${u.email}?`)) {
                                      atualizarPlano(u.id, 'basico');
                                      atualizarExpiracao(u.id, 0);
                                    }
                                  }} 
                                  style={{...styles.smallButton, fontSize: '10px', backgroundColor: '#c62828', padding: '3px 7px'}}
                                >
                                  🚫 Bloquear
                                </button>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '11px', color: '#888' }}>Data manual:</span>
                                <input 
                                   type="date" 
                                   value={datasManual[u.id] || ''}
                                   style={{backgroundColor: '#222', border: '1px solid #444', color: '#FFF', fontSize: '11px', padding: '2px 6px', borderRadius: '4px'}}
                                   onChange={(e) => {
                                     // Apenas armazena o valor localmente — NÃO salva ainda
                                     setDatasManual(prev => ({ ...prev, [u.id]: e.target.value }));
                                   }}
                                />
                                {datasManual[u.id] && (
                                  <button
                                    onClick={() => {
                                      const val = datasManual[u.id];
                                      if (val) {
                                        const [ano, mes, dia] = val.split('-');
                                        const d = new Date(Number(ano), Number(mes) - 1, Number(dia), 23, 59, 59);
                                        const diffDias = Math.ceil((d - new Date()) / (1000 * 60 * 60 * 24));
                                        atualizarExpiracao(u.id, Math.max(1, diffDias));
                                        // Limpa o campo após salvar
                                        setDatasManual(prev => { const n = {...prev}; delete n[u.id]; return n; });
                                      }
                                    }}
                                    style={{
                                      backgroundColor: '#2e7d32',
                                      border: '1px solid #43a047',
                                      color: '#fff',
                                      fontSize: '11px',
                                      padding: '2px 8px',
                                      borderRadius: '4px',
                                      cursor: 'pointer',
                                      fontWeight: 'bold'
                                    }}
                                    title="Confirmar e salvar a data"
                                  >
                                    ✓ Aplicar
                                  </button>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* ABAS LIBERADAS INDIVIDUALMENTE */}
                          <td style={{padding: '16px 12px', verticalAlign: 'top'}}>
                            <div style={{display: 'flex', flexDirection: 'column', gap: '5px', minWidth: '170px'}}>
                              <span style={{fontSize: '10px', color: '#888', marginBottom: '2px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.5px'}}>
                                Abas extras
                              </span>
                              {ABAS_DISPONIVEIS.map(aba => {
                                const abasUser = Array.isArray(u.abas_liberadas) ? u.abas_liberadas : [];
                                const ativa = abasUser.includes(aba.key);
                                return (
                                  <button
                                    key={aba.key}
                                    onClick={() => toggleAbaUsuario(u.id, aba.key)}
                                    title={ativa ? `Remover acesso à aba "${aba.label}"` : `Liberar aba "${aba.label}" para este usuário`}
                                    style={{
                                      display: 'flex', alignItems: 'center', gap: '6px',
                                      backgroundColor: ativa ? 'rgba(76, 175, 80, 0.15)' : 'transparent',
                                      border: `1px solid ${ativa ? '#4CAF50' : '#333'}`,
                                      color: ativa ? '#81C784' : '#666',
                                      borderRadius: '6px',
                                      padding: '3px 8px',
                                      fontSize: '11px',
                                      cursor: 'pointer',
                                      textAlign: 'left',
                                      transition: 'all 0.15s',
                                    }}
                                  >
                                    <span style={{fontSize: '9px', color: ativa ? '#4CAF50' : '#444'}}>
                                      {ativa ? '✓' : '○'}
                                    </span>
                                    {aba.label}
                                  </button>
                                );
                              })}
                              {(() => {
                                const abasUser = Array.isArray(u.abas_liberadas) ? u.abas_liberadas : [];
                                return abasUser.length > 0 ? (
                                  <span style={{fontSize: '9px', color: '#4CAF50', marginTop: '2px'}}>
                                    {abasUser.length} aba(s) extra(s) liberada(s)
                                  </span>
                                ) : (
                                  <span style={{fontSize: '9px', color: '#555', marginTop: '2px'}}>
                                    Nenhuma aba extra
                                  </span>
                                );
                              })()}
                            </div>
                          </td>

                          {/* CURSOS E AÇÕES */}
                          <td style={{padding: '16px 12px'}}>
                            <div style={{display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center'}}>
                              <button 
                                onClick={() => abrirGerenciarAcesso(u)}
                                style={{
                                  ...styles.smallButton,
                                  backgroundColor: qtdCursos > 0 ? 'rgba(33, 150, 243, 0.2)' : '#222',
                                  border: `1px solid ${qtdCursos > 0 ? '#2196F3' : '#444'}`,
                                  color: qtdCursos > 0 ? '#90CAF9' : '#FFF',
                                  padding: '6px 12px', fontSize: '11px', fontWeight: 'bold'
                                }}
                              >
                                📂 {qtdCursos > 0 ? `${qtdCursos} Curso(s) Liberado(s)` : 'Liberar Cursos'}
                              </button>
                              {u.email === 'rodrigoalmeidja@gmail.com' ? (
                                <button
                                  disabled
                                  style={{
                                    ...styles.editButtonSmall,
                                    backgroundColor: '#FFD700',
                                    color: '#000',
                                    padding: '6px 10px',
                                    fontSize: '11px',
                                    border: 'none',
                                    cursor: 'default',
                                    opacity: 1
                                  }}
                                  title="Super Admin — não pode ser alterado"
                                >
                                  👑 Super Admin
                                </button>
                              ) : (
                                <button
                                  onClick={() => toggleAdmin(u.id, u.email, !!u.is_admin)}
                                  title={u.is_admin ? 'Clique para remover acesso Admin' : 'Clique para tornar Admin'}
                                  style={{
                                    ...styles.editButtonSmall,
                                    backgroundColor: u.is_admin ? 'rgba(255, 215, 0, 0.15)' : '#222',
                                    color: u.is_admin ? '#FFD700' : '#AAA',
                                    border: `1px solid ${u.is_admin ? '#FFD700' : '#444'}`,
                                    padding: '6px 10px',
                                    fontSize: '11px',
                                    fontWeight: u.is_admin ? 'bold' : 'normal',
                                    cursor: 'pointer'
                                  }}
                                >
                                  {u.is_admin ? '👑 Admin ✓' : '👤 Tornar Admin'}
                                </button>
                              )}
                              <button 
                                onClick={() => excluirUsuario(u.id, u.email)}
                                style={{...styles.deleteButton, padding: '6px 8px', fontSize: '11px'}}
                                title="Excluir Usuário"
                              >
                                🗑️
                              </button>
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            );
          })()}

          {activeMenu === 'sessoes' && (() => {
            const listaAlunosComSessao = usuarios.map(u => {
              const sessoes = sessoesAtivasPorUsuario[u.id] || [];
              return { ...u, sessoes, qtd: sessoes.length };
            }).sort((a, b) => b.qtd - a.qtd);

            const totalOnline = listaAlunosComSessao.filter(a => a.qtd > 0).length;
            const comMultiplos = listaAlunosComSessao.filter(a => a.qtd > 1);

            return (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: '16px' }}>
                  <div>
                    <h2 style={{ color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span>📱</span> Monitoramento de Sessões e Aparelhos
                    </h2>
                    <span style={{ color: '#888', fontSize: '13px' }}>
                      {totalOnline} aluno(s) com aparelhos conectados agora • {comMultiplos.length} com múltiplos acessos
                    </span>
                  </div>

                  {/* Configuração de Regra Global */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: '#18181C', padding: '8px 16px', borderRadius: '10px', border: '1px solid #333' }}>
                    <span style={{ fontSize: '13px', color: '#AAA', fontWeight: 'bold' }}>Regra Ativa:</span>
                    <select
                      value={regraSessaoGlobal}
                      onChange={(e) => {
                        const novaRegra = e.target.value;
                        setRegraSessaoGlobal(novaRegra);
                        localStorage.setItem('papirando_sessao_regra', novaRegra);
                      }}
                      style={{
                        backgroundColor: '#0F0F12', color: '#FFF', border: '1px solid #444',
                        padding: '6px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none', cursor: 'pointer'
                      }}
                    >
                      <option value="monitorar">1. Apenas Monitorar (Não derruba ninguém)</option>
                      <option value="derrubar_anterior">2. Derrubar sessão anterior (Estilo Netflix)</option>
                      <option value="limite_1">3. Bloquear se tentar mais de 1 aparelho</option>
                      <option value="limite_2">4. Bloquear se tentar mais de 2 aparelhos (Recomendado)</option>
                    </select>
                  </div>
                </div>

                {/* Cards de Resumo */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                  <div style={{ backgroundColor: '#18181C', border: '1px solid #2A2A30', borderRadius: '12px', padding: '16px' }}>
                    <div style={{ color: '#888', fontSize: '12px' }}>Total de Alunos Online</div>
                    <div style={{ color: '#4CAF50', fontSize: '26px', fontWeight: 'bold', marginTop: '6px' }}>{totalOnline}</div>
                  </div>
                  <div style={{ backgroundColor: '#18181C', border: `1px solid ${comMultiplos.length > 0 ? '#F44336' : '#2A2A30'}`, borderRadius: '12px', padding: '16px' }}>
                    <div style={{ color: '#888', fontSize: '12px' }}>Acessos Simultâneos / Suspeitos</div>
                    <div style={{ color: comMultiplos.length > 0 ? '#EF5350' : '#FFF', fontSize: '26px', fontWeight: 'bold', marginTop: '6px' }}>
                      {comMultiplos.length > 0 ? `⚠️ ${comMultiplos.length}` : '0'}
                    </div>
                  </div>
                  <div style={{ backgroundColor: '#18181C', border: '1px solid #2A2A30', borderRadius: '12px', padding: '16px' }}>
                    <div style={{ color: '#888', fontSize: '12px' }}>Modo de Segurança</div>
                    <div style={{ color: '#64B5F6', fontSize: '14px', fontWeight: 'bold', marginTop: '10px' }}>
                      {regraSessaoGlobal === 'monitorar' && 'Apenas Monitorando'}
                      {regraSessaoGlobal === 'derrubar_anterior' && 'Derrubando Sessão Anterior'}
                      {regraSessaoGlobal === 'limite_1' && 'Máximo 1 Tela Simultânea'}
                      {regraSessaoGlobal === 'limite_2' && 'Máximo 2 Telas Simultâneas'}
                    </div>
                  </div>
                </div>

                {/* Tabela de Dispositivos Conectados */}
                <div style={{ overflowX: 'auto', backgroundColor: '#1A1A1A', borderRadius: '12px', padding: '16px', border: '1px solid #333' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', color: '#FFF' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #333', textAlign: 'left' }}>
                        <th style={{ padding: '12px', color: '#AAA', fontWeight: '500' }}>Aluno</th>
                        <th style={{ padding: '12px', color: '#AAA', fontWeight: '500' }}>Plano</th>
                        <th style={{ padding: '12px', color: '#AAA', fontWeight: '500' }}>Aparelhos Conectados</th>
                        <th style={{ padding: '12px', color: '#AAA', fontWeight: '500' }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {listaAlunosComSessao.length === 0 ? (
                        <tr>
                          <td colSpan="4" style={{ padding: '24px', textAlign: 'center', color: '#888' }}>
                            Carregando alunos...
                          </td>
                        </tr>
                      ) : (
                        listaAlunosComSessao.map(u => {
                          const online = u.qtd > 0;
                          const suspeito = u.qtd > 1;

                          return (
                            <tr key={u.id} style={{ borderBottom: '1px solid #26262A', backgroundColor: suspeito ? 'rgba(244, 67, 54, 0.05)' : 'transparent' }}>
                              <td style={{ padding: '14px 12px' }}>
                                <div style={{ fontWeight: '600', fontSize: '14px' }}>{u.email}</div>
                                {(u.nome || u.display_name) && (
                                  <div style={{ color: '#90CAF9', fontSize: '12px', marginTop: '2px' }}>👤 {u.nome || u.display_name}</div>
                                )}
                              </td>
                              <td style={{ padding: '14px 12px' }}>
                                <span style={{
                                  padding: '4px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', textTransform: 'uppercase',
                                  backgroundColor: u.plano === 'premium' ? 'rgba(76,175,80,0.15)' : u.plano === 'medio' ? 'rgba(33,150,243,0.15)' : 'rgba(255,152,0,0.15)',
                                  color: u.plano === 'premium' ? '#81C784' : u.plano === 'medio' ? '#64B5F6' : '#FFB74D'
                                }}>
                                  {u.plano || 'basico'}
                                </span>
                              </td>
                              <td style={{ padding: '14px 12px' }}>
                                {u.qtd === 0 ? (
                                  <span style={{ color: '#666', fontSize: '13px' }}>Nenhum aparelho ativo</span>
                                ) : (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    {u.sessoes.map((s, idx) => (
                                      <div key={idx} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#DDD' }}>
                                        <span>📲</span>
                                        <span>{s.deviceInfo || 'Dispositivo'}</span>
                                        {s.onlineAt && (
                                          <span style={{ color: '#777', fontSize: '11px' }}>
                                            • Visto: {new Date(s.onlineAt).toLocaleTimeString('pt-BR')}
                                          </span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '14px 12px' }}>
                                {u.qtd === 0 ? (
                                  <span style={{ color: '#666', fontSize: '12px' }}>⚪ Offline</span>
                                ) : suspeito ? (
                                  <span style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '6px',
                                    backgroundColor: 'rgba(244,67,54,0.15)', border: '1px solid #F44336',
                                    color: '#EF5350', padding: '4px 10px', borderRadius: '20px', fontSize: '12px', fontWeight: 'bold'
                                  }}>
                                    ⚠️ {u.qtd} Aparelhos Usando Juntos
                                  </span>
                                ) : (
                                  <span style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '6px',
                                    backgroundColor: 'rgba(76,175,80,0.15)', border: '1px solid #4CAF50',
                                    color: '#81C784', padding: '4px 10px', borderRadius: '20px', fontSize: '12px', fontWeight: 'bold'
                                  }}>
                                    🟢 1 Aparelho Online
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {activeMenu === 'metricas' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '25px' }}>
                <h2 style={{ color: '#fff', margin: 0, fontWeight: '800' }}>📈 Indicadores de Desempenho</h2>
                <button
                  onClick={carregarMetricasNegocio}
                  style={{
                    backgroundColor: 'rgba(229, 9, 20, 0.1)',
                    border: '1px solid #E50914',
                    color: '#FFF',
                    padding: '8px 16px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  🔄 Atualizar Dados
                </button>
              </div>

              {metricasNegocio.carregandoMetricas ? (
                <div style={{ color: '#AAA', padding: '40px 0', textAlign: 'center', fontSize: '15px' }}>
                  ⏳ Calculando indicadores e processando banco de dados...
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
                  
                  {/* Row de KPIs de Assinantes */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: '20px'
                  }}>
                    {/* Premium Card */}
                    <div style={{
                      background: 'linear-gradient(135deg, rgba(255, 179, 0, 0.15) 0%, rgba(26, 26, 26, 0.9) 100%)',
                      border: '1px solid rgba(255, 179, 0, 0.3)',
                      borderRadius: '16px',
                      padding: '24px',
                      boxShadow: '0 8px 24px rgba(255, 179, 0, 0.05)'
                    }}>
                      <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#ffb300', textTransform: 'uppercase', letterSpacing: '1px' }}>⭐ Alunos Premium</span>
                      <h3 style={{ fontSize: '36px', color: '#FFF', margin: '12px 0 0', fontWeight: '900' }}>
                        {metricasNegocio.usuariosPorPlano.premium}
                      </h3>
                    </div>

                    {/* Médio Card */}
                    <div style={{
                      background: 'linear-gradient(135deg, rgba(33, 150, 243, 0.15) 0%, rgba(26, 26, 26, 0.9) 100%)',
                      border: '1px solid rgba(33, 150, 243, 0.3)',
                      borderRadius: '16px',
                      padding: '24px',
                      boxShadow: '0 8px 24px rgba(33, 150, 243, 0.05)'
                    }}>
                      <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#2196F3', textTransform: 'uppercase', letterSpacing: '1px' }}>🥈 Alunos Médio</span>
                      <h3 style={{ fontSize: '36px', color: '#FFF', margin: '12px 0 0', fontWeight: '900' }}>
                        {metricasNegocio.usuariosPorPlano.medio}
                      </h3>
                    </div>

                    {/* Básico Card */}
                    <div style={{
                      background: 'linear-gradient(135deg, rgba(255, 152, 0, 0.1) 0%, rgba(26, 26, 26, 0.9) 100%)',
                      border: '1px solid rgba(255, 152, 0, 0.25)',
                      borderRadius: '16px',
                      padding: '24px',
                      boxShadow: '0 8px 24px rgba(255, 152, 0, 0.05)'
                    }}>
                      <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#FF9800', textTransform: 'uppercase', letterSpacing: '1px' }}>🔒 Alunos Básico</span>
                      <h3 style={{ fontSize: '36px', color: '#FFF', margin: '12px 0 0', fontWeight: '900' }}>
                        {metricasNegocio.usuariosPorPlano.basico}
                      </h3>
                    </div>
                  </div>

                  {/* Grid de Tabelas Analíticas */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))',
                    gap: '25px'
                  }}>
                    {/* Preparatórios mais populares */}
                    <div style={{
                      backgroundColor: '#1A1A1A',
                      borderRadius: '16px',
                      padding: '24px',
                      border: '1px solid #333'
                    }}>
                      <h3 style={{ color: '#FFF', margin: '0 0 20px', fontSize: '16px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        🔥 Cursos Preparatórios Mais Assistidos
                      </h3>

                      {metricasNegocio.rankingCursos.length === 0 ? (
                        <div style={{ color: '#666', textAlign: 'center', padding: '30px 0' }}>
                          Nenhum acesso de estudo registrado ainda.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                          {metricasNegocio.rankingCursos.map((curso, idx) => (
                            <div key={idx} style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '15px',
                              borderBottom: idx !== metricasNegocio.rankingCursos.length - 1 ? '1px solid #2A2A2A' : 'none',
                              paddingBottom: idx !== metricasNegocio.rankingCursos.length - 1 ? '15px' : '0'
                            }}>
                              <div style={{
                                width: '30px', height: '30px', borderRadius: '50%', backgroundColor: 'rgba(229, 9, 20, 0.15)',
                                color: '#E50914', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold'
                              }}>
                                #{idx + 1}
                              </div>
                              <div style={{ width: '60px', height: '36px', borderRadius: '6px', overflow: 'hidden', backgroundColor: '#000' }}>
                                {curso.capa ? (
                                  <img src={curso.capa} alt="Capa" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                ) : (
                                  <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>📚</div>
                                )}
                              </div>
                              <div style={{ flex: 1 }}>
                                <div style={{ color: '#FFF', fontWeight: 'bold', fontSize: '14px' }}>{curso.nome}</div>
                                <div style={{ color: '#888', fontSize: '12px', marginTop: '3px' }}>
                                  {curso.acessos} vídeoaulas acessadas • {curso.horasTotais.toFixed(1)} horas assistidas
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* TOP 5 Estudantes Engajados */}
                    <div style={{
                      backgroundColor: '#1A1A1A',
                      borderRadius: '16px',
                      padding: '24px',
                      border: '1px solid #333'
                    }}>
                      <h3 style={{ color: '#FFF', margin: '0 0 20px', fontSize: '16px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        🏆 Alunos de Alta Performance
                      </h3>

                      {metricasNegocio.topAlunos.length === 0 ? (
                        <div style={{ color: '#666', textAlign: 'center', padding: '30px 0' }}>
                          Nenhum progresso de estudante registrado no banco de dados.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                          {metricasNegocio.topAlunos.map((aluno, idx) => (
                            <div key={idx} style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '15px',
                              borderBottom: idx !== metricasNegocio.topAlunos.length - 1 ? '1px solid #2A2A2A' : 'none',
                              paddingBottom: idx !== metricasNegocio.topAlunos.length - 1 ? '15px' : '0'
                            }}>
                              <div style={{
                                width: '30px', height: '30px', borderRadius: '50%', backgroundColor: 'rgba(76, 175, 80, 0.15)',
                                color: '#4CAF50', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold'
                              }}>
                                #{idx + 1}
                              </div>
                              <div style={{ flex: 1 }}>
                                <div style={{ color: '#FFF', fontWeight: 'bold', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  {aluno.nome}
                                  <span style={{
                                    fontSize: '9px', padding: '2px 6px', borderRadius: '4px',
                                    backgroundColor: aluno.plano === 'premium' ? 'rgba(76,175,80,0.15)' : 'rgba(255,152,0,0.15)',
                                    color: aluno.plano === 'premium' ? '#4CAF50' : '#FF9800'
                                  }}>
                                    {String(aluno.plano).toUpperCase()}
                                  </span>
                                </div>
                                <div style={{ color: '#888', fontSize: '12px', marginTop: '3px' }}>
                                  {aluno.concluidas} concluídas de {aluno.totalAulas} assistidas • {((aluno.tempoSegundos || 0) / 3600).toFixed(1)} horas líquidas
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modal global de acesso do usuário — POR CONCURSO/CARREIRA */}
      {usuarioEditandoAcesso && (() => {
        const liberados = usuarioEditandoAcesso.preparatorios_liberados || [];
        const carreiraAtual = carreiras.find(c => c.id === carreiraAcessoId);

        // Preparatórios filtrados pela busca
        const prepsFiltrados = preparatorios.filter(p =>
          !buscaPrepAcesso || (p.nome || '').toLowerCase().includes(buscaPrepAcesso.toLowerCase())
        );

        // Contagem de acessos ativos
        const qtdTotal = liberados.length;

        // Acessos da carreira selecionada
        const acessosDestaCarreira = liberados.filter(k => k.startsWith(`${carreiraAcessoId}:`));

        return (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: '#1A1A1A', borderRadius: '16px', padding: '24px',
            width: '100%', maxWidth: '720px', maxHeight: '90vh',
            display: 'flex', flexDirection: 'column', gap: '12px',
            border: '1px solid #333', boxShadow: '0 20px 60px rgba(0,0,0,0.8)'
          }}>
            {/* CABEÇALHO */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h3 style={{color: '#FFF', margin: 0, fontSize: '18px'}}>🔑 Liberar Cursos por Concurso</h3>
                <p style={{color: '#90CAF9', margin: '4px 0 0', fontSize: '13px'}}>
                  {usuarioEditandoAcesso.email}
                  {(usuarioEditandoAcesso.nome || usuarioEditandoAcesso.display_name) && (
                    <span style={{ color: '#AAA', marginLeft: '8px' }}>({usuarioEditandoAcesso.nome || usuarioEditandoAcesso.display_name})</span>
                  )}
                </p>
              </div>
              <button 
                onClick={() => setUsuarioEditandoAcesso(null)}
                style={{ background: 'transparent', border: 'none', color: '#AAA', fontSize: '20px', cursor: 'pointer', padding: '4px' }}
              >✕</button>
            </div>

            {/* ABAS DE NAVEGAÇÃO DO MODAL */}
            <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid #333', paddingBottom: '10px' }}>
              <button
                type="button"
                onClick={() => setAbaModalAcesso('combo')}
                style={{
                  padding: '8px 16px', borderRadius: '8px', border: 'none', cursor: 'pointer',
                  fontSize: '12px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '6px',
                  backgroundColor: abaModalAcesso === 'combo' ? '#2196F3' : '#222',
                  color: abaModalAcesso === 'combo' ? '#FFF' : '#AAA',
                  transition: 'all 0.15s'
                }}
              >
                🎁 Modo Promoção / Combo (Vários Concursos)
              </button>
              <button
                type="button"
                onClick={() => setAbaModalAcesso('individual')}
                style={{
                  padding: '8px 16px', borderRadius: '8px', border: 'none', cursor: 'pointer',
                  fontSize: '12px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '6px',
                  backgroundColor: abaModalAcesso === 'individual' ? '#2196F3' : '#222',
                  color: abaModalAcesso === 'individual' ? '#FFF' : '#AAA',
                  transition: 'all 0.15s'
                }}
              >
                🏛️ Concurso Único (1 Edital por vez)
              </button>
            </div>

            {abaModalAcesso === 'combo' ? (
              <>
                {/* 1. SELETOR DE CONCURSOS DO COMBO */}
                <div style={{ backgroundColor: '#141414', border: '1px solid #2e2e2e', borderRadius: '10px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '14px' }}>🎯</span>
                      <span style={{ color: '#FFF', fontSize: '12px', fontWeight: 'bold' }}>
                        1. Selecione os Concursos do Combo / Promoção:
                      </span>
                      <span style={{ color: carreirasSelecionadasCombo.length > 0 ? '#4CAF50' : '#FF9800', fontSize: '11px', fontWeight: 'bold' }}>
                        ({carreirasSelecionadasCombo.length} selecionado{carreirasSelecionadasCombo.length === 1 ? '' : 's'})
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={selecionarTodasCarreirasCombo}
                        style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #444', backgroundColor: '#222', color: '#FFF', fontSize: '10px', cursor: 'pointer' }}
                      >
                        ☑️ Marcar Todos
                      </button>
                      <button
                        type="button"
                        onClick={limparCarreirasCombo}
                        style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #444', backgroundColor: '#222', color: '#AAA', fontSize: '10px', cursor: 'pointer' }}
                      >
                        ✕ Limpar
                      </button>
                    </div>
                  </div>

                  {/* CHIPS CLICÁVEIS DE CONCURSOS */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '110px', overflowY: 'auto', paddingRight: '2px' }}>
                    {carreiras.map(c => {
                      const isSel = carreirasSelecionadasCombo.includes(c.id);
                      const qtdLib = liberados.filter(k => k.startsWith(`${c.id}:`)).length;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => toggleCarreiraNoCombo(c.id)}
                          style={{
                            padding: '6px 10px', borderRadius: '8px', cursor: 'pointer', fontSize: '11px', fontWeight: '600',
                            backgroundColor: isSel ? 'rgba(33, 150, 243, 0.25)' : '#1f1f1f',
                            border: `1px solid ${isSel ? '#2196F3' : '#333'}`,
                            color: isSel ? '#90CAF9' : '#888',
                            display: 'flex', alignItems: 'center', gap: '6px', transition: 'all 0.15s'
                          }}
                        >
                          <span>{isSel ? '✅' : '◻️'}</span>
                          <span>{c.icone || '📌'} {c.nome}</span>
                          {qtdLib > 0 && (
                            <span style={{ fontSize: '9px', backgroundColor: '#2e7d32', color: '#FFF', padding: '1px 5px', borderRadius: '999px' }}>
                              {qtdLib}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. BARRA DE BUSCA + AÇÕES EM LOTE NO COMBO */}
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                  <input
                    type="text"
                    placeholder="🔍 Filtrar cursos..."
                    value={buscaPrepAcesso}
                    onChange={(e) => setBuscaPrepAcesso(e.target.value)}
                    style={{
                      flex: 1, minWidth: '180px', padding: '8px 12px', borderRadius: '8px',
                      border: '1px solid #444', backgroundColor: '#111', color: '#FFF', fontSize: '12px', outline: 'none'
                    }}
                  />
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      style={{ ...styles.smallButton, backgroundColor: '#2e7d32', fontSize: '11px', padding: '6px 12px' }}
                      onClick={liberarTudoParaCombo}
                      title="Liberar todos os preparatórios para os concursos selecionados no combo"
                      disabled={carreirasSelecionadasCombo.length === 0}
                    >
                      ⚡ Liberar TUDO no Combo ({carreirasSelecionadasCombo.length})
                    </button>
                    <button
                      type="button"
                      style={{ ...styles.smallButton, backgroundColor: '#555', fontSize: '11px', padding: '6px 12px' }}
                      onClick={bloquearTudoDoCombo}
                      title="Bloquear todos os preparatórios dos concursos selecionados no combo"
                      disabled={carreirasSelecionadasCombo.length === 0}
                    >
                      🗑️ Limpar Combo
                    </button>
                  </div>
                </div>

                {/* 3. LISTA DE CURSOS COM CONTROLE POR CONCURSO SELECIONADO */}
                <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '6px', paddingRight: '4px' }}>
                  {prepsFiltrados.map(prep => {
                    const concursosComAcesso = carreirasSelecionadasCombo.filter(cId => liberados.includes(`${cId}:${prep.id}`));
                    const totalSelecionados = carreirasSelecionadasCombo.length;
                    const todosLiberados = totalSelecionados > 0 && concursosComAcesso.length === totalSelecionados;
                    const parcialmenteLiberado = concursosComAcesso.length > 0 && !todosLiberados;

                    return (
                      <div key={prep.id} style={{
                        backgroundColor: todosLiberados ? 'rgba(76, 175, 80, 0.12)' : parcialmenteLiberado ? 'rgba(255, 152, 0, 0.1)' : '#222',
                        borderRadius: '10px',
                        border: `1px solid ${todosLiberados ? 'rgba(76, 175, 80, 0.45)' : parcialmenteLiberado ? 'rgba(255, 152, 0, 0.4)' : '#333'}`,
                        padding: '10px 14px',
                        display: 'flex', flexDirection: 'column', gap: '8px',
                        transition: 'all 0.15s'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                            <span style={{ fontSize: '22px' }}>{renderIcon(prep.logo)}</span>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ color: '#FFF', fontWeight: 'bold', fontSize: '13px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {prep.nome}
                              </div>
                              <span style={{
                                fontSize: '11px', fontWeight: '600',
                                color: todosLiberados ? '#4CAF50' : parcialmenteLiberado ? '#FFB74D' : '#888'
                              }}>
                                {totalSelecionados === 0 
                                  ? '⚠️ Selecione ao menos 1 concurso acima' 
                                  : todosLiberados 
                                  ? `🟢 Liberado em todos os ${totalSelecionados} concursos do combo` 
                                  : parcialmenteLiberado 
                                  ? `🟡 Liberado em ${concursosComAcesso.length} de ${totalSelecionados} concursos do combo` 
                                  : '⚪ Bloqueado nos concursos do combo'}
                              </span>
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => liberarPrepParaCombo(prep.id)}
                              disabled={totalSelecionados === 0}
                              style={{
                                padding: '6px 12px', borderRadius: '6px', border: 'none',
                                cursor: totalSelecionados === 0 ? 'not-allowed' : 'pointer',
                                fontSize: '11px', fontWeight: 'bold',
                                backgroundColor: '#2e7d32', color: '#FFF', opacity: totalSelecionados === 0 ? 0.5 : 1
                              }}
                              title="Liberar para todos os concursos selecionados no combo"
                            >
                              ⚡ Liberar no Combo ({totalSelecionados})
                            </button>
                            {concursosComAcesso.length > 0 && (
                              <button
                                type="button"
                                onClick={() => bloquearPrepDoCombo(prep.id)}
                                style={{
                                  padding: '6px 10px', borderRadius: '6px', border: 'none',
                                  cursor: 'pointer', fontSize: '11px', fontWeight: 'bold',
                                  backgroundColor: '#c62828', color: '#FFF'
                                }}
                                title="Bloquear dos concursos selecionados no combo"
                              >
                                ✕ Bloquear
                              </button>
                            )}
                          </div>
                        </div>

                        {/* MINI-CHIPS PARA CONTROLE CIRÚRGICO POR CONCURSO DENTRO DO CURSO */}
                        {totalSelecionados > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', paddingTop: '4px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                            <span style={{ fontSize: '10px', color: '#777', alignSelf: 'center', marginRight: '4px' }}>Ajuste individual:</span>
                            {carreirasSelecionadasCombo.map(cId => {
                              const carr = carreiras.find(c => c.id === cId);
                              const chave = `${cId}:${prep.id}`;
                              const temAcesso = liberados.includes(chave);
                              return (
                                <button
                                  key={cId}
                                  type="button"
                                  onClick={() => toggleAcessoCarreiraPrep(cId, prep.id)}
                                  style={{
                                    padding: '2px 8px', borderRadius: '6px', cursor: 'pointer', fontSize: '10px',
                                    backgroundColor: temAcesso ? 'rgba(76, 175, 80, 0.2)' : '#181818',
                                    border: `1px solid ${temAcesso ? '#4CAF50' : '#333'}`,
                                    color: temAcesso ? '#81C784' : '#666',
                                    display: 'flex', alignItems: 'center', gap: '4px'
                                  }}
                                  title={`Clique para ${temAcesso ? 'bloquear' : 'liberar'} ${prep.nome} especificamente na ${carr?.nome || cId}`}
                                >
                                  <span>{temAcesso ? '✓' : '＋'}</span>
                                  <span>{carr?.icone || '📌'} {carr?.nome || cId}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {prepsFiltrados.length === 0 && (
                    <div style={{ color: '#666', textAlign: 'center', padding: '24px', fontSize: '13px' }}>
                      Nenhum preparatório encontrado com o termo digitado.
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* ABA CONCURSO ÚNICO */
              <>
                {/* SELETOR DE CONCURSO / CARREIRA */}
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <label style={{ color: '#AAA', fontSize: '12px', whiteSpace: 'nowrap' }}>Concurso / Carreira:</label>
                  <select
                    value={carreiraAcessoId}
                    onChange={e => setCarreiraAcessoId(e.target.value)}
                    style={{
                      flex: 1, minWidth: '200px', padding: '10px 14px', borderRadius: '8px',
                      border: '1px solid #444', backgroundColor: '#111', color: '#FFF', fontSize: '13px', outline: 'none'
                    }}
                  >
                    {carreiras.map(c => {
                      const qtdAqui = liberados.filter(k => k.startsWith(`${c.id}:`)).length;
                      return <option key={c.id} value={c.id}>{c.icone} {c.nome}{qtdAqui > 0 ? ` (${qtdAqui} liberados)` : ''}</option>;
                    })}
                  </select>
                </div>

                {/* BUSCA + AÇÕES RÁPIDAS POR CARREIRA */}
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flex: 1, minWidth: '220px' }}>
                    <input
                      type="text"
                      placeholder="🔍 Buscar preparatório..."
                      value={buscaPrepAcesso}
                      onChange={(e) => setBuscaPrepAcesso(e.target.value)}
                      style={{
                        flex: 1, padding: '8px 12px', borderRadius: '8px',
                        border: '1px solid #444', backgroundColor: '#111', color: '#FFF', fontSize: '12px', outline: 'none'
                      }}
                    />
                    <span style={{ color: acessosDestaCarreira.length > 0 ? '#4CAF50' : '#888', fontSize: '11px', fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                      {acessosDestaCarreira.length} liberado(s)
                    </span>
                  </div>
                  <button
                    type="button"
                    style={{ ...styles.smallButton, backgroundColor: '#2e7d32', fontSize: '11px', padding: '6px 12px' }}
                    onClick={() => liberarTodosPrepsDoConcurso(carreiraAcessoId)}
                    title={`Liberar todos os cursos para ${carreiraAtual?.nome || 'este concurso'}`}
                  >
                    ⚡ Liberar Todos p/ {carreiraAtual?.nome || 'Concurso'}
                  </button>
                  <button
                    type="button"
                    style={{ ...styles.smallButton, backgroundColor: '#555', fontSize: '11px', padding: '6px 12px' }}
                    onClick={() => bloquearTodosPrepsDoConcurso(carreiraAcessoId)}
                  >
                    🗑️ Limpar
                  </button>
                </div>

                {/* LISTA DE PREPARATÓRIOS */}
                <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '6px', paddingRight: '4px' }}>
                  {carreiraAcessoId && prepsFiltrados.map(prep => {
                    const chaveAcesso = `${carreiraAcessoId}:${prep.id}`;
                    const isLiberado = liberados.includes(chaveAcesso);

                    return (
                      <div key={prep.id} style={{
                        backgroundColor: isLiberado ? 'rgba(76, 175, 80, 0.12)' : '#222',
                        borderRadius: '10px',
                        border: `1px solid ${isLiberado ? 'rgba(76, 175, 80, 0.45)' : '#333'}`,
                        padding: '10px 14px',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px',
                        transition: 'all 0.15s'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                          <span style={{ fontSize: '22px' }}>{renderIcon(prep.logo)}</span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ color: '#FFF', fontWeight: 'bold', fontSize: '13px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {prep.nome}
                            </div>
                            <span style={{
                              fontSize: '10px', fontWeight: '600',
                              color: isLiberado ? '#4CAF50' : '#666'
                            }}>
                              {isLiberado ? `🟢 Liberado para ${carreiraAtual?.nome || 'este concurso'}` : '⚪ Bloqueado'}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleAcessoCarreiraPrep(carreiraAcessoId, prep.id)}
                          style={{
                            padding: '7px 14px', borderRadius: '8px', border: 'none',
                            cursor: 'pointer', fontSize: '11px', fontWeight: 'bold',
                            transition: 'all 0.15s', whiteSpace: 'nowrap',
                            backgroundColor: isLiberado ? '#c62828' : '#2e7d32',
                            color: '#FFF'
                          }}
                        >
                          {isLiberado ? '✕ Bloquear' : '⚡ Liberar'}
                        </button>
                      </div>
                    );
                  })}

                  {prepsFiltrados.length === 0 && (
                    <div style={{ color: '#666', textAlign: 'center', padding: '24px', fontSize: '13px' }}>
                      Nenhum preparatório encontrado.
                    </div>
                  )}
                </div>
              </>
            )}

            {/* RESUMO DE ACESSOS CONCEDIDOS (CHIPS) */}
            {qtdTotal > 0 && (
              <div style={{
                backgroundColor: '#111', borderRadius: '10px', padding: '10px 14px',
                border: '1px solid #2a2a2a', maxHeight: '120px', overflowY: 'auto'
              }}>
                <div style={{ fontSize: '11px', color: '#AAA', fontWeight: 'bold', marginBottom: '6px' }}>
                  📋 Resumo de Acessos Ativos ({qtdTotal}):
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {liberados.map(chave => {
                    const parts = chave.split(':');
                    const cId = parts[0];
                    const pId = parts.slice(1).join(':');
                    const carr = carreiras.find(c => c.id === cId);
                    const prep = preparatorios.find(p => p.id === pId);
                    return (
                      <span key={chave} style={{
                        display: 'inline-flex', alignItems: 'center', gap: '5px',
                        backgroundColor: 'rgba(76,175,80,0.15)', border: '1px solid rgba(76,175,80,0.35)',
                        borderRadius: '999px', padding: '3px 10px', fontSize: '11px', color: '#81C784'
                      }}>
                        {carr?.icone || '📌'} {carr?.nome || cId} • {prep?.nome || pId}
                        <button
                          onClick={() => removerAcessoChave(chave)}
                          style={{
                            background: 'transparent', border: 'none', color: '#ff6b6b',
                            cursor: 'pointer', fontSize: '12px', padding: '0 2px', fontWeight: 'bold'
                          }}
                          title="Remover este acesso"
                        >✕</button>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* RODAPÉ */}
            <div style={{display: 'flex', gap: '10px', borderTop: '1px solid #333', paddingTop: '12px'}}>
              <button 
                style={{...styles.addButton, flex: 2, padding: '12px', fontSize: '14px', fontWeight: 'bold'}} 
                onClick={salvarAcessoUsuario}
              >
                💾 Salvar Acessos do Aluno
              </button>
              <button 
                style={{...styles.deleteButton, flex: 1, padding: '12px', fontSize: '14px', backgroundColor: '#333'}} 
                onClick={() => setUsuarioEditandoAcesso(null)}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}

function getStyles(isDark) {
  const bg = isDark ? '#121212' : '#F5F5F5';
  const text = isDark ? '#F5F5F5' : '#121212';
  const cardBg = isDark ? '#1A1A1A' : '#FFFFFF';
  const inputBg = isDark ? '#222' : '#EAEAEA';
  const border = isDark ? '#333' : '#CCC';
  const headerBg = isDark ? '#111' : '#FFFFFF';
  const sidebarBg = isDark ? '#1A1A1A' : '#FFFFFF';
  const textMuted = isDark ? '#AAA' : '#666';

  return {
    container: { minHeight: '100vh', backgroundColor: bg, fontFamily: 'Inter, sans-serif', color: text },
    header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 40px', backgroundColor: headerBg, borderBottom: `1px solid ${border}` },
    title: { color: text, margin: 0, fontSize: '24px' },
    mainContainer: { display: 'flex' },
    sidebar: { width: '220px', backgroundColor: sidebarBg, minHeight: 'calc(100vh - 70px)', padding: '20px 0', borderRight: `1px solid ${border}` },
    menuButton: { width: '100%', padding: '14px 20px', backgroundColor: 'transparent', border: 'none', color: textMuted, cursor: 'pointer', textAlign: 'left', fontSize: '14px', transition: 'all 0.2s' },
    menuButtonActive: { backgroundColor: '#E50914', color: '#FFF' },
    content: { flex: 1, padding: '32px 40px', maxWidth: 'calc(100% - 220px)' },
    formCard: { display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '24px', backgroundColor: cardBg, padding: '20px', borderRadius: '12px', border: `1px solid ${border}` },
    input: { padding: '12px', backgroundColor: inputBg, border: `1px solid ${border}`, color: text, borderRadius: '8px' },
    inputSmall: { padding: '8px', backgroundColor: inputBg, border: `1px solid ${border}`, color: text, borderRadius: '6px', fontSize: '12px' },
    inputMedium: { padding: '8px', backgroundColor: inputBg, border: `1px solid ${border}`, color: text, borderRadius: '6px', fontSize: '12px', width: '200px' },
    select: { padding: '12px', backgroundColor: inputBg, border: `1px solid ${border}`, color: text, borderRadius: '8px' },
    addButton: { padding: '12px', backgroundColor: '#2196F3', border: 'none', color: '#fff', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' },
    smallButton: { padding: '8px 16px', backgroundColor: '#4CAF50', border: 'none', color: '#fff', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' },
    miniButton: { padding: '4px 8px', backgroundColor: '#555', border: 'none', color: '#fff', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' },
    saveButtonSmall: { padding: '8px 12px', backgroundColor: '#2196F3', border: 'none', color: '#fff', borderRadius: '6px', cursor: 'pointer' },
    cancelButtonSmall: { padding: '8px 12px', backgroundColor: '#666', border: 'none', color: '#fff', borderRadius: '6px', cursor: 'pointer' },
    editButtonSmall: { padding: '4px 8px', backgroundColor: '#2196F3', border: 'none', color: '#fff', borderRadius: '4px', cursor: 'pointer', marginRight: '4px' },
    deleteButton: { padding: '4px 12px', backgroundColor: '#E53935', border: 'none', color: '#fff', borderRadius: '4px', cursor: 'pointer' },
    deleteButtonSmall: { padding: '2px 8px', backgroundColor: '#E53935', border: 'none', color: '#fff', borderRadius: '4px', cursor: 'pointer', fontSize: '10px', marginLeft: '8px' },
    item: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', backgroundColor: cardBg, borderRadius: '8px', border: `1px solid ${border}`, marginBottom: '8px', flexWrap: 'wrap', gap: '8px' },
    itemDetail: { fontSize: '12px', color: textMuted },
    actionButtons: { display: 'flex', gap: '4px' },
    moveButton: { padding: '4px 8px', backgroundColor: '#666', border: 'none', color: '#fff', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' },
    editButton: { padding: '4px 8px', backgroundColor: '#FF9800', border: 'none', color: '#fff', borderRadius: '4px', cursor: 'pointer' },
    editForm: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', width: '100%' },
    infoText: { color: textMuted, marginBottom: '20px' },
    prepTitle: { color: text, fontSize: '16px', margin: '20px 0 16px', borderLeft: '3px solid #E50914', paddingLeft: '12px' },
    treeItem: { marginBottom: '16px', border: `1px solid ${border}`, borderRadius: '8px', overflow: 'hidden' },
    treeHeader: { display: 'flex', alignItems: 'center', gap: '12px', padding: '16px', backgroundColor: inputBg, cursor: 'pointer' },
    treeIcon: { fontSize: '20px' },
    treeName: { flex: 1, fontWeight: 'bold', color: text },
    treeCount: { fontSize: '12px', color: textMuted },
    treeArrow: { fontSize: '12px', color: textMuted },
    treeChildren: { padding: '16px', backgroundColor: cardBg, borderTop: `1px solid ${border}` },
    treeSubItem: { marginBottom: '12px', border: `1px solid ${border}`, borderRadius: '6px', overflow: 'hidden' },
    treeSubHeader: { display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', backgroundColor: inputBg, cursor: 'pointer' },
    treeSubChildren: { padding: '12px', backgroundColor: cardBg, borderTop: `1px solid ${border}` },
    treeSubSubItem: { marginBottom: '8px', border: `1px solid ${border}`, borderRadius: '4px', overflow: 'hidden' },
    treeSubSubHeader: { display: 'flex', alignItems: 'center', gap: '12px', padding: '10px', backgroundColor: inputBg, cursor: 'pointer' },
    treeSubSubChildren: { padding: '10px', backgroundColor: cardBg, borderTop: `1px solid ${border}` },
    addForm: { display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center' },
    aulaItem: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', backgroundColor: inputBg, borderRadius: '4px', marginBottom: '4px' },
    carreirasGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '16px', marginBottom: '24px' },
    carreiraCard: { display: 'flex', alignItems: 'center', gap: '16px', padding: '18px', backgroundColor: cardBg, borderRadius: '18px', border: `1px solid ${border}`, cursor: 'pointer', transition: 'all 0.2s ease', boxShadow: '0 14px 24px rgba(0,0,0,0.1)' },
    carreiraCardSelected: { borderColor: '#E50914', backgroundColor: isDark ? '#1f131f' : '#ffebee', boxShadow: '0 18px 30px rgba(229,9,20,0.18)' },
    carreiraIcon: { fontSize: '30px', width: '40px', textAlign: 'center' },
    carreiraCardBody: { display: 'flex', flexDirection: 'column', gap: '4px' },
    carreiraNome: { fontSize: '16px', color: text, fontWeight: '700' },
    carreiraCapaLabel: { fontSize: '12px', color: textMuted, backgroundColor: inputBg, padding: '4px 8px', borderRadius: '999px', alignSelf: 'flex-start' },
    carreiraGroup: { marginBottom: '28px', paddingBottom: '16px', borderBottom: `1px solid ${border}` },
    carreiraGroupHeader: { display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' },
    carreiraGroupIcon: { fontSize: '20px' },
    carreiraGroupTitle: { color: text, fontSize: '18px', fontWeight: '700', margin: 0 },
    vinculoPrepCard: { backgroundColor: cardBg, borderRadius: '12px', marginBottom: '16px', border: `1px solid ${border}`, overflow: 'hidden' },
    vinculoPrepHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', backgroundColor: inputBg },
    checkboxLabel: { display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer', color: text },
    prepLogo: { fontSize: '24px', marginRight: '4px' },
    prepNome: { fontSize: '16px', fontWeight: 'bold', color: text },
    expandButton: { padding: '6px 12px', backgroundColor: border, border: 'none', color: text, borderRadius: '6px', cursor: 'pointer', fontSize: '12px' },
    vinculoDetails: { padding: '20px', borderTop: `1px solid ${border}` },
    vinculoDisciplina: { marginBottom: '16px', backgroundColor: inputBg, borderRadius: '8px', overflow: 'hidden' },
    vinculoDisciplinaHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', backgroundColor: cardBg, cursor: 'pointer', fontWeight: 'bold', color: text },
    vinculoModulos: { padding: '12px' },
    vinculoModulo: { marginLeft: '16px', marginBottom: '12px', padding: '8px', backgroundColor: cardBg, borderRadius: '6px' },
    vinculoAulas: { marginLeft: '24px', marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' },
    checkboxLabelAula: { display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer', padding: '4px 0', marginLeft: '16px', color: text }
  };
}

export default AdminPage;
