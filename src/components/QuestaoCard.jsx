import React, { useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import QuestaoLousaCanvas from './QuestaoLousaCanvas';
import QuestaoComentarios from './QuestaoComentarios';

export default function QuestaoCard({ questao, numero, userEmail, userId, onRespondeu, ultimaResposta }) {
  const [eliminadas, setEliminadas] = useState([]);
  const [respostaMarcada, setRespostaMarcada] = useState(null);
  const [status, setStatus] = useState(null); // 'acertou', 'errou', ou null
  const [loading, setLoading] = useState(false);
  const [mostrarComentario, setMostrarComentario] = useState(false);
  const [favorita, setFavorita] = useState(false);
  const [expandirTexto, setExpandirTexto] = useState(false);
  const [noCaderno, setNoCaderno] = useState(false);
  const [salvandoChute, setSalvandoChute] = useState(false);
  const [modoLousa, setModoLousa] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [modalReporteAberto, setModalReporteAberto] = useState(false);
  const [motivoReporte, setMotivoReporte] = useState('Gabarito incorreto');
  const [comentarioReporte, setComentarioReporte] = useState('');
  const [enviandoReporte, setEnviandoReporte] = useState(false);
  const [reporteEnviado, setReporteEnviado] = useState(false);
  const [erroReporte, setErroReporte] = useState('');
  const [mostrarComentariosAlunos, setMostrarComentariosAlunos] = useState(false);
  const [qtdComentariosAlunos, setQtdComentariosAlunos] = useState(0);
  const [ultimaRespostaLocal, setUltimaRespostaLocal] = useState(null);

  useEffect(() => {
    // Resetar estado quando mudar de questão (se renderizado no mesmo componente)
    setEliminadas([]);
    setRespostaMarcada(null);
    setStatus(null);
    setMostrarComentario(false);
    setNoCaderno(false);
    setModalReporteAberto(false);
    setMotivoReporte('Gabarito incorreto');
    setComentarioReporte('');
    setReporteEnviado(false);
    setErroReporte('');
    setMostrarComentariosAlunos(false);
    setQtdComentariosAlunos(0);

    const checkSeFavorita = async () => {
      if (!userEmail) return;
      try {
        const { data } = await supabase
          .from('questoes_favoritas')
          .select('id')
          .eq('questao_id', questao.id)
          .eq('user_email', userEmail);
        if (data && data.length > 0) setFavorita(true);
        else setFavorita(false);
      } catch (e) {
        console.error(e);
      }
    };

    checkSeFavorita();
  }, [questao.id, userEmail]);

  useEffect(() => {
    if (ultimaResposta === 'loading') return;
    if (ultimaResposta !== undefined) {
      setUltimaRespostaLocal(ultimaResposta);
      return;
    }

    let ativo = true;
    if (!userEmail || !questao?.id) {
      setUltimaRespostaLocal(null);
      return;
    }

    (async () => {
      try {
        const { data } = await supabase
          .from('questoes_respostas')
          .select('questao_id, alternativa_marcada, correta, created_at')
          .eq('user_email', userEmail)
          .eq('questao_id', questao.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (ativo) setUltimaRespostaLocal(data || null);
      } catch (e) {
        console.error(e);
      }
    })();

    return () => { ativo = false; };
  }, [questao.id, userEmail, ultimaResposta]);

  const toggleFavorito = async () => {
    if (!userEmail) return alert("Faça login para favoritar.");
    try {
      if (favorita) {
        await supabase
          .from('questoes_favoritas')
          .delete()
          .eq('questao_id', questao.id)
          .eq('user_email', userEmail);
        setFavorita(false);
      } else {
        await supabase
          .from('questoes_favoritas')
          .insert([{ questao_id: questao.id, user_email: userEmail }]);
        setFavorita(true);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const toggleEliminada = (letra) => {
    if (eliminadas.includes(letra)) {
      setEliminadas(eliminadas.filter(l => l !== letra));
    } else {
      setEliminadas([...eliminadas, letra]);
      if (respostaMarcada === letra) setRespostaMarcada(null);
    }
  };

  const gabLower = (questao.gabarito || '').toLowerCase().trim();
  
  // Detecta se é Certo/Errado — IMPORTANTE: não confundir gabarito 'C' ou 'E'
  // de múltipla escolha com Certo/Errado. As letras isoladas 'c' e 'e' só indicam
  // Certo/Errado quando a modalidade NÃO é Múltipla Escolha.
  const isMultiplaEscolha = questao.modalidade === 'Multipla Escolha';
  const isCertoErrado = questao.modalidade === 'Certo/Errado'
    || gabLower === 'certo' || gabLower === 'errado'
    || (!isMultiplaEscolha && (gabLower === 'c' || gabLower === 'e'))
    || (questao.alternativa_a && questao.alternativa_a.toLowerCase().includes('certo') && questao.alternativa_b && questao.alternativa_b.toLowerCase().includes('errado'));

  // Normaliza o gabarito: 'Certo' ou 'C' → 'A', 'Errado' ou 'E' → 'B'
  let gabaritoNormalizado = questao.gabarito;
  if (isCertoErrado) {
    if (gabLower === 'certo' || gabLower === 'c') {
      gabaritoNormalizado = 'A';
    } else if (gabLower === 'errado' || gabLower === 'e') {
      gabaritoNormalizado = 'B';
    }
  }

  // Monta as alternativas
  let alternativas = [
    { letra: 'A', texto: questao.alternativa_a },
    { letra: 'B', texto: questao.alternativa_b },
    { letra: 'C', texto: questao.alternativa_c },
    { letra: 'D', texto: questao.alternativa_d },
    { letra: 'E', texto: questao.alternativa_e },
  ].filter(alt => alt.texto && String(alt.texto).trim() !== '');

  // Se é Certo/Errado e não tem alternativas, gera automaticamente
  if (isCertoErrado && alternativas.length === 0) {
    alternativas = [
      { letra: 'A', texto: 'Certo' },
      { letra: 'B', texto: 'Errado' },
    ];
  } else if (isCertoErrado && alternativas.length > 0) {
    // Garante que o texto fique legível se vier como apenas "C" ou "E"
    if (alternativas[0].texto.toLowerCase().trim() === 'c') alternativas[0].texto = 'Certo';
    if (alternativas[1] && alternativas[1].texto.toLowerCase().trim() === 'e') alternativas[1].texto = 'Errado';
  }

  // Removemos qualquer numeração que venha no texto (ex: "14. ", "14 - ") para evitar confusão com o contador real
  let enunciadoLimpo = questao.enunciado 
    ? questao.enunciado.replace(/^\s*\d+[.\-)]\s*/, '')
    : '';

  let imagemEnunciado = null;
  const matchImg = enunciadoLimpo.match(/\[IMG:(.+?)\]/);
  if (matchImg) {
    imagemEnunciado = matchImg[1].trim();
    enunciadoLimpo = enunciadoLimpo.replace(/\[IMG:(.+?)\]/, '').trim();
  }

    const registrarNoCaderno = async (isErro, foiChute = false, altMarcada = respostaMarcada) => {
      if (!userEmail) return;
      try {
        const { data: existente } = await supabase
          .from('caderno_erros')
          .select('id, qtd_erros, etapa_revisao, acertos_seguidos')
          .eq('user_email', userEmail)
          .eq('questao_id', questao.id)
          .maybeSingle();

        if (isErro) {
          if (existente) {
            await supabase
              .from('caderno_erros')
              .update({
                resposta_marcada: altMarcada,
                resposta_correta: gabaritoNormalizado,
                data_erro: new Date().toISOString(),
                qtd_erros: (existente.qtd_erros || 1) + 1,
                status: 'pendente',
                etapa_revisao: 0,
                acertos_seguidos: 0,
                proxima_revisao: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                updated_at: new Date().toISOString()
              })
              .eq('id', existente.id);
          } else {
            await supabase
              .from('caderno_erros')
              .insert([{
                user_id: userId || null,
                user_email: userEmail,
                questao_id: questao.id,
                resposta_marcada: altMarcada,
                resposta_correta: gabaritoNormalizado,
                data_erro: new Date().toISOString(),
                qtd_erros: 1,
                tipo_erro: 'Falta de conhecimento',
                status: 'pendente',
                etapa_revisao: 0,
                acertos_seguidos: 0,
                proxima_revisao: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
              }]);
          }
          setNoCaderno(true);
        } else if (foiChute) {
          // Usuário acertou mas marcou no chute
          if (existente) {
            await supabase
              .from('caderno_erros')
              .update({
                tipo_erro: 'Chute',
                status: 'pendente',
                proxima_revisao: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                updated_at: new Date().toISOString()
              })
              .eq('id', existente.id);
          } else {
            await supabase
              .from('caderno_erros')
              .insert([{
                user_id: userId || null,
                user_email: userEmail,
                questao_id: questao.id,
                resposta_marcada: altMarcada,
                resposta_correta: gabaritoNormalizado,
                data_erro: new Date().toISOString(),
                qtd_erros: 0,
                tipo_erro: 'Chute',
                status: 'pendente',
                etapa_revisao: 0,
                acertos_seguidos: 0,
                proxima_revisao: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
              }]);
          }
          setNoCaderno(true);
        } else if (existente) {
          // Usuário acertou uma questão que já estava no caderno (revisão)
          const novosAcertos = (existente.acertos_seguidos || 0) + 1;
          const proximaEtapa = (existente.etapa_revisao || 0) + 1;
          const dominada = novosAcertos >= 3;
          
          let diasProxima = 1;
          if (proximaEtapa === 1) diasProxima = 7;
          else if (proximaEtapa >= 2) diasProxima = 30;

          await supabase
            .from('caderno_erros')
            .update({
              acertos_seguidos: novosAcertos,
              etapa_revisao: proximaEtapa,
              status: dominada ? 'dominada' : 'em_revisao',
              ultima_revisao: new Date().toISOString(),
              proxima_revisao: dominada ? null : new Date(Date.now() + diasProxima * 24 * 60 * 60 * 1000).toISOString(),
              updated_at: new Date().toISOString()
            })
            .eq('id', existente.id);
        }
      } catch (err) {
        console.error('Erro ao atualizar caderno de erros:', err);
      }
    };

    const responder = async () => {
    if (!respostaMarcada) return alert('Selecione uma alternativa.');
    if (status) return; // já respondeu

    setLoading(true);
    const correta = respostaMarcada === gabaritoNormalizado;
    
    try {
      if (userEmail) {
        await supabase.from('questoes_respostas').insert([{
          user_id: userId || '00000000-0000-0000-0000-000000000000',
          user_email: userEmail,
          questao_id: questao.id,
          alternativa_marcada: respostaMarcada,
          correta: correta
        }]);
        // Registro no Caderno de Erros (automático se errou ou avança revisão se acertou)
        await registrarNoCaderno(!correta, false, respostaMarcada);
      }
      
      setStatus(correta ? 'acertou' : 'errou');
      setUltimaRespostaLocal({
        questao_id: questao.id,
        alternativa_marcada: respostaMarcada,
        correta,
        created_at: new Date().toISOString()
      });
      if (onRespondeu) onRespondeu({ ...questao, acertou: correta, alternativa_marcada: respostaMarcada });
    } catch (error) {
      console.error('Erro ao salvar resposta', error);
      alert('Erro ao salvar sua resposta.');
    } finally {
      setLoading(false);
    }
  };

  const handleMarcarChute = async () => {
    if (!userEmail) return alert('Faça login para adicionar ao caderno.');
    setSalvandoChute(true);
    try {
      await registrarNoCaderno(false, true, respostaMarcada);
      alert('Adicionada ao Caderno de Erros como Chute!');
    } catch (e) {
      console.error(e);
    } finally {
      setSalvandoChute(false);
    }
  };

  const corPrimaria = '#2196F3';
  const corAcerto = '#4CAF50';
  const corErro = '#F44336';

  const formatarTextoLimpo = (htmlOuTexto) => {
    if (!htmlOuTexto) return '';
    let t = String(htmlOuTexto);
    // Tratar quebras comuns
    t = t.replace(/<br\s*\/?>/gi, '\n');
    t = t.replace(/<\/p>/gi, '\n\n');
    t = t.replace(/<\/div>/gi, '\n');
    t = t.replace(/<\/li>/gi, '\n');
    // Remover outras tags html
    t = t.replace(/<[^>]+>/g, '');
    // Entidades HTML comuns
    t = t.replace(/&nbsp;/g, ' ')
         .replace(/&amp;/g, '&')
         .replace(/&lt;/g, '<')
         .replace(/&gt;/g, '>')
         .replace(/&quot;/g, '"')
         .replace(/&#39;/g, "'");
    return t.replace(/\n{3,}/g, '\n\n').trim();
  };

  const copiarQuestao = async () => {
    try {
      const cabecalho = [];
      if (numero || questao.numero_questao) cabecalho.push(`Questão ${numero || questao.numero_questao}`);
      if (questao.disciplina) cabecalho.push(questao.disciplina);
      if (questao.assunto) cabecalho.push(questao.assunto);
      
      const meta = [questao.banca, questao.ano, questao.orgao, questao.cargo].filter(Boolean).join(' - ');
      
      let textoCompleto = '';
      if (cabecalho.length > 0) textoCompleto += `${cabecalho.join(' > ')}\n`;
      if (meta) textoCompleto += `${meta}\n`;
      if (textoCompleto) textoCompleto += '\n';

      if (questao.texto_associado) {
        textoCompleto += `[Texto Associado]\n${formatarTextoLimpo(questao.texto_associado)}\n\n`;
      }

      if (questao.enunciado) {
        textoCompleto += `${formatarTextoLimpo(questao.enunciado)}\n\n`;
      }

      if (alternativas && alternativas.length > 0) {
        alternativas.forEach(alt => {
          if (alt.texto) {
            textoCompleto += `${alt.letra}) ${formatarTextoLimpo(alt.texto)}\n`;
          }
        });
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(textoCompleto.trim());
      } else {
        // Fallback para navegadores antigos ou sem permissão direta
        const textarea = document.createElement('textarea');
        textarea.value = textoCompleto.trim();
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }

      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch (err) {
      console.error('Erro ao copiar questão:', err);
      alert('Não foi possível copiar automaticamente.');
    }
  };

  const MOTIVOS_REPORTE = [
    'Gabarito incorreto',
    'Enunciado com erro ou incompleto',
    'Alternativas erradas ou faltando',
    'Explicação / comentário incorreto',
    'Disciplina ou assunto incorreto',
    'Outro erro'
  ];

  const enviarReporte = async (e) => {
    e.preventDefault();
    if (!userEmail) {
      setErroReporte('Faça login para reportar um erro na questão.');
      return;
    }
    if (!comentarioReporte.trim()) {
      setErroReporte('Por favor, descreva o erro encontrado no campo de comentário.');
      return;
    }

    setEnviandoReporte(true);
    setErroReporte('');
    try {
      const { error } = await supabase
        .from('questoes_reportes')
        .insert([{
          questao_id: questao.id,
          user_id: userId || null,
          user_email: userEmail,
          motivo: motivoReporte,
          comentario: comentarioReporte.trim(),
          status: 'pendente'
        }]);

      if (error) {
        const msg = String(error.message || '');
        if (error.code === 'PGRST205' || error.code === '42P01' || msg.includes('questoes_reportes')) {
          setErroReporte('Tabela de reportes ainda não configurada no banco de dados. Contate o administrador.');
        } else {
          setErroReporte('Erro ao enviar reporte: ' + msg);
        }
        return;
      }

      setReporteEnviado(true);
      setComentarioReporte('');
      setModalReporteAberto(false);
    } catch (err) {
      console.error('Erro ao reportar questão:', err);
      setErroReporte('Não foi possível enviar o reporte. Tente novamente.');
    } finally {
      setEnviandoReporte(false);
    }
  };

  const isResolvida = Boolean(ultimaRespostaLocal);
  const foiAcertoUltima = ultimaRespostaLocal?.correta;

  const formatarAltMarcada = (letra) => {
    if (!letra) return '—';
    if (isCertoErrado) {
      if (letra === 'A') return 'Certo';
      if (letra === 'B') return 'Errado';
    }
    return `Alternativa ${letra}`;
  };

  const formatarDataResposta = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  };

  return (
    <div 
      style={{
        position: 'relative',
        backgroundColor: '#1E1E24',
        borderRadius: '12px',
        marginBottom: '20px',
        border: modoLousa
          ? '1px solid #FFD700'
          : isResolvida
            ? `1.5px solid ${foiAcertoUltima ? 'rgba(76, 175, 80, 0.55)' : 'rgba(255, 152, 0, 0.55)'}`
            : '1px solid #333',
        color: '#FFF',
        boxShadow: modoLousa
          ? '0 4px 18px rgba(255, 215, 0, 0.15)'
          : isResolvida
            ? `0 4px 16px ${foiAcertoUltima ? 'rgba(76, 175, 80, 0.12)' : 'rgba(255, 152, 0, 0.12)'}`
            : '0 4px 12px rgba(0,0,0,0.2)',
        overflow: 'hidden',
        transition: 'border 0.2s, box-shadow 0.2s'
      }}>
      {/* HEADER DA QUESTÃO - LINHA 1: Número | Badge ID | Badge Resolvida | Breadcrumb */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '10px',
        padding: '10px 16px',
        borderBottom: '1px solid #333',
        backgroundColor: isResolvida ? '#23292C' : '#25252D',
        flexWrap: 'wrap'
      }}>
        {/* Badge ID PC */}
        {questao.id && (
          <div 
            title="ID Único da Questão"
            style={{ backgroundColor: '#444', color: '#FFF', padding: '6px 12px', borderRadius: '4px', fontSize: '14px', letterSpacing: '0.5px', fontFamily: 'monospace' }}
          >
            PC-{questao.id.substring(0, 6).toUpperCase()}
          </div>
        )}
        {/* Número da questão */}
        {(numero || questao.numero_questao) && (
          <div style={{ backgroundColor: corPrimaria, color: '#FFF', fontWeight: 'bold', padding: '6px 12px', borderRadius: '4px', fontSize: '14px', letterSpacing: '0.5px' }}>
            Questão {numero || questao.numero_questao}
          </div>
        )}
        {/* Badge de Destaque: Questão já resolvida */}
        {isResolvida && (
          <div
            title={`Resolvida em ${formatarDataResposta(ultimaRespostaLocal.created_at)}`}
            style={{
              backgroundColor: foiAcertoUltima ? 'rgba(76, 175, 80, 0.2)' : 'rgba(255, 152, 0, 0.2)',
              border: `1px solid ${foiAcertoUltima ? '#4CAF50' : '#FF9800'}`,
              color: foiAcertoUltima ? '#81C784' : '#FFB74D',
              fontWeight: '800',
              padding: '5px 11px',
              borderRadius: '20px',
              fontSize: '12px',
              letterSpacing: '0.5px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px'
            }}
          >
            <span>✓</span>
            <span>RESOLVIDA</span>
          </div>
        )}

        {/* Breadcrumb Disciplina > Assunto */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          {questao.disciplina && (
            <span style={{ fontSize: '13px', color: '#DDD', fontWeight: '500' }}>
              {questao.disciplina}
            </span>
          )}
          {questao.assunto && (
            <>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#AAA" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg>
              <span style={{ fontSize: '13px', color: '#DDD', fontWeight: '500' }}>
                {questao.assunto}
              </span>
            </>
          )}
          {questao.subassunto && (
            <>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#AAA" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg>
              <span style={{ fontSize: '13px', color: '#DDD', fontWeight: '500' }}>
                {questao.subassunto}
              </span>
            </>
          )}
        </div>

        {/* Ações à Direita: Botão Copiar Questão + Botão Lousa / Rascunho + Favorito */}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            onClick={copiarQuestao}
            style={{
              background: copiado ? 'rgba(76, 175, 80, 0.15)' : 'rgba(255, 255, 255, 0.05)',
              border: `1px solid ${copiado ? '#4CAF50' : '#444'}`,
              borderRadius: '6px',
              color: copiado ? '#81C784' : '#CCC',
              padding: '4px 10px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s ease',
              boxShadow: copiado ? '0 0 10px rgba(76, 175, 80, 0.25)' : 'none'
            }}
            title="Copiar texto da questão e alternativas para colar no ChatGPT, Claude ou outra IA"
          >
            {copiado ? (
              <>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
                <span>Copiado!</span>
              </>
            ) : (
              <>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                </svg>
                <span>Copiar Questão</span>
              </>
            )}
          </button>

          <button
            onClick={() => setModoLousa(v => !v)}
            style={{
              background: modoLousa ? 'rgba(255, 215, 0, 0.2)' : 'rgba(255, 255, 255, 0.05)',
              border: `1px solid ${modoLousa ? '#FFD700' : '#444'}`,
              borderRadius: '6px',
              color: modoLousa ? '#FFD700' : '#CCC',
              padding: '4px 10px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s ease',
              boxShadow: modoLousa ? '0 0 10px rgba(255, 215, 0, 0.25)' : 'none'
            }}
            title={modoLousa ? "Ocultar / Desativar modo desenho e marca-texto" : "Ativar modo caneta, marca-texto e rascunho (Tablet e PC)"}
          >
            <span style={{ fontSize: '13px' }}>✏️</span>
            <span>{modoLousa ? 'Anotando (Ativo)' : 'Rascunho / Lousa'}</span>
          </button>

          <button
            onClick={toggleFavorito}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '20px', color: favorita ? '#FFC107' : '#CCC', transition: '0.2s', padding: '2px' }}
            title={favorita ? "Remover dos Favoritos" : "Favoritar"}
          >
            {favorita ? '★' : '☆'}
          </button>
        </div>
      </div>

      {/* HEADER DA QUESTÃO - LINHA 2: Ano | Banca | Órgão | Prova */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '16px',
        padding: '7px 16px',
        borderBottom: '1px solid #333',
        flexWrap: 'wrap',
        fontSize: '12px', color: '#AAA'
      }}>
        {questao.ano && (
          <span><strong style={{ color: '#DDD', fontWeight: '600' }}>Ano:</strong> {questao.ano}</span>
        )}
        {questao.banca && (
          <span><strong style={{ color: '#DDD', fontWeight: '600' }}>Banca:</strong>{' '}
            <span style={{ color: '#FFB74D', fontWeight: '600' }}>{questao.banca}</span>
          </span>
        )}
        {questao.orgao && (
          <span><strong style={{ color: '#DDD', fontWeight: '600' }}>Órgão:</strong>{' '}
            <span style={{ color: '#FFB74D', fontWeight: '600' }}>{questao.orgao}</span>
          </span>
        )}
        {questao.cargo && (
          <span><strong style={{ color: '#DDD', fontWeight: '600' }}>Cargo:</strong>{' '}
            <span style={{ color: '#FFB74D', fontWeight: '600' }}>{questao.cargo}</span>
          </span>
        )}
        {(questao.banca || questao.ano || questao.orgao || questao.cargo) && (
          <span style={{ color: '#FFB74D', fontWeight: '500' }}>
            {[questao.banca, questao.ano, questao.orgao, questao.cargo].filter(Boolean).join(' - ')}
          </span>
        )}
      </div>

      {/* FAIXA DE DESTAQUE DA ÚLTIMA RESPOSTA (quando já resolvida) */}
      {isResolvida && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            padding: '8px 16px',
            backgroundColor: foiAcertoUltima ? 'rgba(76, 175, 80, 0.1)' : 'rgba(255, 152, 0, 0.1)',
            borderBottom: `1px solid ${foiAcertoUltima ? 'rgba(76, 175, 80, 0.25)' : 'rgba(255, 152, 0, 0.25)'}`,
            fontSize: '12.5px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{ color: foiAcertoUltima ? '#81C784' : '#FFB74D', fontWeight: '700' }}>
              {foiAcertoUltima ? '✅ Acertou na última tentativa' : '❌ Errou na última tentativa'}
            </span>
            <span style={{ color: '#DDD' }}>
              Última resposta:{' '}
              <strong style={{ color: '#FFF', backgroundColor: 'rgba(255,255,255,0.08)', padding: '2px 8px', borderRadius: '4px' }}>
                {formatarAltMarcada(ultimaRespostaLocal.alternativa_marcada)}
              </strong>
            </span>
          </div>
          {ultimaRespostaLocal.created_at && (
            <span style={{ color: '#AAA', fontSize: '12px' }}>
              🗓️ Respondida em <strong style={{ color: '#DDD' }}>{formatarDataResposta(ultimaRespostaLocal.created_at)}</strong>
            </span>
          )}
        </div>
      )}

      {/* Camada Lousa / Rascunho Digital envolvendo apenas o conteúdo (mantém alinhamento fixo ao fechar) */}
      <QuestaoLousaCanvas 
        ativo={modoLousa} 
        questaoId={questao.id}
        onFechar={() => setModoLousa(false)} 
      >

      {/* CORPO DA QUESTÃO */}
      <div style={{ padding: '20px 20px 0 20px' }}>
        
        {/* TEXTO ASSOCIADO */}
        {questao.texto_associado && (
          <div style={{ marginBottom: '20px' }}>
            <button 
              onClick={() => setExpandirTexto(!expandirTexto)}
              style={{
                position: 'relative', zIndex: 35,
                display: 'inline-flex', alignItems: 'center', gap: '8px', 
                backgroundColor: 'transparent', color: '#FF9800', 
                border: '1px solid #FF9800', borderRadius: '20px', 
                padding: '6px 14px', cursor: 'pointer', fontSize: '14px',
                fontWeight: '500', transition: 'all 0.2s ease'
              }}
              onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(255, 152, 0, 0.1)' }}
              onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent' }}
            >
              Texto associado
              <svg 
                width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                style={{ transform: expandirTexto ? 'rotate(45deg)' : 'none', transition: 'transform 0.2s' }}
              >
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>
            
            {expandirTexto && (
              <div 
                style={{
                  marginTop: '12px', padding: '16px', backgroundColor: '#252525', 
                  borderLeft: '4px solid #FF9800', borderRadius: '4px',
                  fontSize: '14px', lineHeight: '1.7', color: '#CCC', whiteSpace: 'pre-wrap'
                }}
                dangerouslySetInnerHTML={{ __html: questao.texto_associado }}
              />
            )}
          </div>
        )}

        {/* ENUNCIADO */}
        <div 
          style={{ fontSize: '15px', lineHeight: '1.75', marginBottom: '20px', color: '#FFF', whiteSpace: 'pre-wrap' }}
          dangerouslySetInnerHTML={{ __html: enunciadoLimpo }}
        />
        {/* IMAGEM DO ENUNCIADO */}
        {imagemEnunciado && (
          <div style={{ marginBottom: '20px', textAlign: 'center' }}>
            <img src={imagemEnunciado} alt="Imagem da questão" style={{ maxWidth: '100%', borderRadius: '8px', border: '1px solid #333' }} />
          </div>
        )}
      </div>

      {/* ALTERNATIVAS */}
      <div style={{ padding: '0 20px', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '20px' }}>
        {alternativas.map(alt => {
          const isEliminada = eliminadas.includes(alt.letra);
          const isSelecionada = respostaMarcada === alt.letra;
          const isGabarito = status && alt.letra === gabaritoNormalizado;
          const isErroUser = status && isSelecionada && !isGabarito;

          let bgColor = '#2A2A33';
          let borderColor = '#444';
          let textColor = isEliminada ? '#777' : '#FFF';

          if (isSelecionada && !status) {
            borderColor = corPrimaria;
            bgColor = 'rgba(33, 150, 243, 0.1)';
          }

          if (status) {
            if (isGabarito) {
              bgColor = 'rgba(76, 175, 80, 0.1)';
              borderColor = corAcerto;
              textColor = '#FFF';
            } else if (isErroUser) {
              bgColor = 'rgba(244, 67, 54, 0.1)';
              borderColor = corErro;
              textColor = '#FFF';
            }
          }

          return (
            <div key={alt.letra} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              {/* Botão Tesoura (Eliminar) - Sempre clicável mesmo com a lousa ativa */}
              <button
                onClick={() => toggleEliminada(alt.letra)}
                disabled={status !== null}
                style={{
                  position: 'relative',
                  zIndex: 35,
                  background: 'none', border: 'none', color: isEliminada ? corErro : '#888',
                  cursor: status ? 'default' : 'pointer', fontSize: '18px', padding: '6px',
                  borderRadius: '6px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'background 0.2s, transform 0.1s'
                }}
                title={isEliminada ? "Restaurar alternativa" : "Riscar alternativa"}
              >
                {isEliminada ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7v6h6"></path><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"></path></svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><line x1="20" y1="4" x2="8.12" y2="15.88"></line><line x1="14.47" y1="14.48" x2="20" y2="20"></line><line x1="8.12" y1="8.12" x2="12" y2="12"></line></svg>
                )}
              </button>
              
              <div 
                data-alt-row="true"
                onClick={() => {
                  if (status) return;
                  if (eliminadas.includes(alt.letra)) {
                    setEliminadas(eliminadas.filter(l => l !== alt.letra));
                  }
                  setRespostaMarcada(alt.letra);
                }}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  padding: '12px 16px',
                  borderRadius: '8px',
                  backgroundColor: bgColor,
                  border: `1px solid ${borderColor}`,
                  cursor: status ? 'default' : 'pointer',
                  textDecoration: isEliminada && !isGabarito ? 'line-through' : 'none',
                  color: textColor,
                  transition: 'all 0.2s',
                  opacity: (isEliminada && !isGabarito) ? 0.5 : 1
                }}
              >
                {/* Letra da alternativa como pill selecionável com zIndex superior */}
                <span 
                  data-alt-letter="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (status) return;
                    if (eliminadas.includes(alt.letra)) {
                      setEliminadas(eliminadas.filter(l => l !== alt.letra));
                    }
                    setRespostaMarcada(alt.letra);
                  }}
                  style={{ 
                    position: 'relative',
                    zIndex: 35,
                    cursor: 'pointer',
                    fontWeight: 'bold', 
                    marginRight: '12px', 
                    padding: '3px 8px',
                    borderRadius: '6px',
                    backgroundColor: isSelecionada ? corPrimaria : 'rgba(255,255,255,0.08)',
                    color: isSelecionada ? '#FFF' : (isGabarito ? corAcerto : (isErroUser ? corErro : '#DDD')),
                    border: isSelecionada ? `1px solid ${corPrimaria}` : '1px solid transparent'
                  }}
                  title="Clique para selecionar esta alternativa"
                >
                  {alt.letra})
                </span>
                <span style={{ flex: 1, lineHeight: '1.5' }} dangerouslySetInnerHTML={{ __html: alt.texto }} />
                
                {status && isGabarito && <span style={{ color: corAcerto, fontWeight: 'bold' }}>✓ Correta</span>}
                {status && isErroUser && <span style={{ color: corErro, fontWeight: 'bold' }}>✗ Incorreta</span>}
              </div>
            </div>
          );
        })}
      </div>

      {/* AÇÕES DA QUESTÃO */}
      <div style={{ position: 'relative', zIndex: 35, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', padding: '16px 20px', borderTop: '1px solid #333' }}>
        <div style={{ display: 'flex', gap: '12px' }}>
          {!status ? (
            <button
              onClick={responder}
              disabled={loading || !respostaMarcada}
              style={{
                position: 'relative',
                zIndex: 35,
                backgroundColor: respostaMarcada ? corPrimaria : '#444',
                color: '#FFF',
                border: 'none',
                padding: '10px 24px',
                borderRadius: '8px',
                fontWeight: 'bold',
                cursor: respostaMarcada && !loading ? 'pointer' : 'not-allowed',
                transition: '0.2s'
              }}
            >
              {loading ? 'Respondendo...' : 'Responder'}
            </button>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ 
                padding: '10px 24px', 
                borderRadius: '8px', 
                fontWeight: 'bold', 
                backgroundColor: 'rgba(0, 0, 0, 0.6)',
                backdropFilter: 'blur(4px)',
                color: status === 'acertou' ? corAcerto : corErro,
                border: `1px solid ${status === 'acertou' ? 'rgba(76, 175, 80, 0.5)' : 'rgba(244, 67, 54, 0.5)'}`,
                boxShadow: `0 4px 12px ${status === 'acertou' ? 'rgba(76, 175, 80, 0.15)' : 'rgba(244, 67, 54, 0.15)'}`,
                textTransform: 'uppercase',
                letterSpacing: '1px',
                fontSize: '13px'
              }}>
                {status === 'acertou' ? 'Você Acertou' : 'Você Errou'}
              </span>

              {status === 'errou' && (
                <span style={{
                  fontSize: '12px',
                  color: '#FF8A80',
                  backgroundColor: 'rgba(244, 67, 54, 0.15)',
                  border: '1px solid rgba(244, 67, 54, 0.3)',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}>
                  📖 Adicionada ao Caderno de Erros
                </span>
              )}

              {status === 'acertou' && (
                <button
                  onClick={handleMarcarChute}
                  disabled={salvandoChute || noCaderno}
                  style={{
                    backgroundColor: noCaderno ? 'rgba(255, 152, 0, 0.2)' : 'transparent',
                    color: '#FFB74D',
                    border: '1px solid #FF9800',
                    padding: '8px 14px',
                    borderRadius: '8px',
                    cursor: noCaderno ? 'default' : 'pointer',
                    fontSize: '12px',
                    fontWeight: 'bold',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                  title="Mesmo acertando, envie para o Caderno de Erros para revisar depois"
                >
                  🎯 {noCaderno ? 'No Caderno (Chute)' : (salvandoChute ? 'Adicionando...' : 'Marquei no Chute')}
                </button>
              )}
              <button
                onClick={() => setMostrarComentario(!mostrarComentario)}
                style={{
                  backgroundColor: 'transparent',
                  color: '#FFF',
                  border: '1px solid #666',
                  padding: '10px 20px',
                  borderRadius: '8px',
                  cursor: 'pointer'
                }}
              >
                {mostrarComentario ? 'Ocultar Explicação' : 'Ver Explicação'}
              </button>
            </div>
          )}
        </div>

        {/* Botões à direita na barra de ações: Comentários da Comunidade + Reportar Erro */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            onClick={() => setMostrarComentariosAlunos(v => !v)}
            style={{
              position: 'relative',
              zIndex: 35,
              backgroundColor: mostrarComentariosAlunos ? 'rgba(33, 150, 243, 0.18)' : 'rgba(255, 255, 255, 0.05)',
              color: mostrarComentariosAlunos ? '#90CAF9' : '#DDD',
              border: `1px solid ${mostrarComentariosAlunos ? '#2196F3' : '#444'}`,
              padding: '8px 14px',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s'
            }}
            title="Ver e publicar explicações ou comentários de outros alunos"
          >
            <span>💬</span>
            <span>
              {mostrarComentariosAlunos ? 'Ocultar Comentários' : 'Comentários'}
              {qtdComentariosAlunos > 0 ? ` (${qtdComentariosAlunos})` : ''}
            </span>
          </button>

          <button
            onClick={() => {
              setErroReporte('');
              setModalReporteAberto(true);
            }}
            style={{
              position: 'relative',
              zIndex: 35,
              backgroundColor: reporteEnviado ? 'rgba(76, 175, 80, 0.12)' : 'rgba(255, 152, 0, 0.08)',
              color: reporteEnviado ? '#81C784' : '#FFB74D',
              border: `1px solid ${reporteEnviado ? '#4CAF50' : 'rgba(255, 152, 0, 0.35)'}`,
              padding: '8px 14px',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s'
            }}
            title="Informar erro no enunciado, alternativas, gabarito ou explicação"
          >
            <span>{reporteEnviado ? '✓' : '🚩'}</span>
            <span>{reporteEnviado ? 'Erro Reportado' : 'Reportar Erro'}</span>
          </button>
        </div>
      </div>

      </QuestaoLousaCanvas>

      {/* COMENTÁRIOS DA QUESTÃO */}
      {mostrarComentario && (
        <div style={{
          margin: '0 20px 20px',
          backgroundColor: '#2A2A33',
          padding: '20px',
          borderRadius: '8px',
          borderLeft: `4px solid ${corPrimaria}`,
          animation: 'fadeIn 0.3s'
        }}>
          <h4 style={{ margin: '0 0 12px 0', color: corPrimaria }}>Explicação</h4>
          {questao.comentario ? (
            <div 
              style={{ fontSize: '15px', lineHeight: '1.6', whiteSpace: 'pre-wrap', color: '#DDD' }}
              dangerouslySetInnerHTML={{ __html: questao.comentario }}
            />
          ) : (
            <div style={{ fontSize: '15px', lineHeight: '1.6', whiteSpace: 'pre-wrap', color: '#DDD' }}>
              Nenhuma explicação disponível para esta questão no momento.
            </div>
          )}
          {questao.referencia_legal && (
            <div style={{ marginTop: '16px', padding: '12px', backgroundColor: '#333', borderRadius: '6px', fontSize: '14px', color: '#CCC' }}>
              <strong style={{ color: '#FFF' }}>Fundamentação Legal:</strong><br/>
              {questao.referencia_legal}
            </div>
          )}
        </div>
      )}

      {/* COMENTÁRIOS E EXPLICAÇÕES DOS ALUNOS */}
      <QuestaoComentarios
        questaoId={questao.id}
        aberto={mostrarComentariosAlunos}
        onContagemAtualizada={setQtdComentariosAlunos}
      />

      {/* MODAL REPORTAR ERRO NA QUESTÃO */}
      {modalReporteAberto && (
        <div
          onClick={() => !enviandoReporte && setModalReporteAberto(false)}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.78)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              backgroundColor: '#1E1E24',
              border: '1px solid rgba(255, 152, 0, 0.4)',
              borderRadius: '14px',
              padding: '24px',
              maxWidth: '480px',
              width: '100%',
              color: '#FFF',
              boxShadow: '0 20px 60px rgba(0,0,0,0.85)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px', color: '#FFB74D' }}>
                <span>🚩</span> Reportar Erro na Questão
              </h3>
              <button
                type="button"
                onClick={() => !enviandoReporte && setModalReporteAberto(false)}
                style={{ background: 'none', border: 'none', color: '#888', cursor: 'pointer', fontSize: '20px', lineHeight: 1 }}
              >
                ✕
              </button>
            </div>

            <div style={{
              fontSize: '12px', color: '#AAA', marginBottom: '16px',
              padding: '8px 12px', backgroundColor: '#141419', borderRadius: '8px', border: '1px solid #2A2A35'
            }}>
              {questao.id && (
                <strong style={{ color: '#90CAF9', fontFamily: 'monospace', marginRight: '8px' }}>
                  PC-{questao.id.substring(0, 6).toUpperCase()}
                </strong>
              )}
              <span>{[questao.disciplina, questao.banca, questao.ano].filter(Boolean).join(' • ')}</span>
            </div>

            <form onSubmit={enviarReporte}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#CCC', marginBottom: '6px' }}>
                Qual o tipo de erro?
              </label>
              <select
                value={motivoReporte}
                onChange={e => setMotivoReporte(e.target.value)}
                style={{
                  width: '100%', padding: '10px 12px', borderRadius: '8px',
                  border: '1px solid #444', backgroundColor: '#141419', color: '#FFF',
                  fontSize: '14px', marginBottom: '14px', outline: 'none'
                }}
              >
                {MOTIVOS_REPORTE.map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>

              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#CCC', marginBottom: '6px' }}>
                Comentário / Detalhes do erro *
              </label>
              <textarea
                value={comentarioReporte}
                onChange={e => setComentarioReporte(e.target.value)}
                placeholder="Descreva o erro encontrado (ex: gabarito alterado, erro de digitação na alternativa B, texto cortado...)"
                rows={4}
                style={{
                  width: '100%', padding: '10px 12px', borderRadius: '8px',
                  border: '1px solid #444', backgroundColor: '#141419', color: '#FFF',
                  fontSize: '14px', resize: 'vertical', boxSizing: 'border-box',
                  outline: 'none', lineHeight: '1.5'
                }}
              />

              {erroReporte && (
                <div style={{
                  marginTop: '10px', padding: '10px 12px', borderRadius: '8px',
                  backgroundColor: 'rgba(244, 67, 54, 0.12)', border: '1px solid rgba(244, 67, 54, 0.4)',
                  color: '#FF8A80', fontSize: '13px'
                }}>
                  {erroReporte}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '18px' }}>
                <button
                  type="button"
                  disabled={enviandoReporte}
                  onClick={() => setModalReporteAberto(false)}
                  style={{
                    backgroundColor: 'transparent', border: '1px solid #555', color: '#CCC',
                    padding: '9px 18px', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '600'
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={enviandoReporte}
                  style={{
                    backgroundColor: '#FF9800', border: 'none', color: '#000',
                    padding: '9px 20px', borderRadius: '8px',
                    cursor: enviandoReporte ? 'not-allowed' : 'pointer',
                    fontSize: '13px', fontWeight: 'bold', opacity: enviandoReporte ? 0.7 : 1
                  }}
                >
                  {enviandoReporte ? 'Enviando...' : 'Enviar Reporte'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
