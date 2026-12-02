import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../services/supabase';

export const SQL_TABELA_REPORTES = `CREATE TABLE IF NOT EXISTS public.questoes_reportes (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  questao_id uuid NOT NULL,
  user_id uuid,
  user_email text,
  motivo text NOT NULL,
  comentario text NOT NULL,
  status text DEFAULT 'pendente',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.questoes_reportes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios autenticados podem reportar"
  ON public.questoes_reportes FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Usuarios autenticados podem gerenciar reportes"
  ON public.questoes_reportes FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);`;

export default function AdminReportesQuestoes({ aberto, onFechar, onEditarQuestao, onAtualizarContagem }) {
  const [reportes, setReportes] = useState([]);
  const [questoesMap, setQuestoesMap] = useState({});
  const [loading, setLoading] = useState(false);
  const [filtroStatus, setFiltroStatus] = useState('pendente');
  const [tabelaNaoExiste, setTabelaNaoExiste] = useState(false);
  const [sqlCopiado, setSqlCopiado] = useState(false);

  const carregarReportes = useCallback(async () => {
    setLoading(true);
    setTabelaNaoExiste(false);
    try {
      const { data, error } = await supabase
        .from('questoes_reportes')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        const msg = String(error.message || '');
        if (error.code === 'PGRST205' || error.code === '42P01' || msg.includes('questoes_reportes')) {
          setTabelaNaoExiste(true);
          setReportes([]);
          if (onAtualizarContagem) onAtualizarContagem(0);
          return;
        }
        throw error;
      }

      const lista = data || [];
      setReportes(lista);

      const pendentes = lista.filter(r => !r.status || r.status === 'pendente').length;
      if (onAtualizarContagem) onAtualizarContagem(pendentes);

      const qIds = [...new Set(lista.map(r => r.questao_id).filter(Boolean))];
      if (qIds.length > 0) {
        const { data: qData } = await supabase
          .from('questoes')
          .select('*')
          .in('id', qIds);
        if (qData) {
          const map = {};
          qData.forEach(q => { map[q.id] = q; });
          setQuestoesMap(map);
        }
      }
    } catch (err) {
      console.error('Erro ao carregar reportes:', err);
      alert('Erro ao carregar reportes: ' + (err.message || err));
    } finally {
      setLoading(false);
    }
  }, [onAtualizarContagem]);

  useEffect(() => {
    if (aberto) {
      carregarReportes();
    }
  }, [aberto, carregarReportes]);

  if (!aberto) return null;

  const alterarStatus = async (id, novoStatus) => {
    try {
      const { error } = await supabase
        .from('questoes_reportes')
        .update({ status: novoStatus })
        .eq('id', id);
      if (error) throw error;

      setReportes(prev => {
        const atualizada = prev.map(r => r.id === id ? { ...r, status: novoStatus } : r);
        const pendentes = atualizada.filter(r => !r.status || r.status === 'pendente').length;
        if (onAtualizarContagem) onAtualizarContagem(pendentes);
        return atualizada;
      });
    } catch (err) {
      alert('Erro ao atualizar status: ' + err.message);
    }
  };

  const excluirReporte = async (id) => {
    if (!window.confirm('Excluir este reporte?')) return;
    try {
      const { error } = await supabase
        .from('questoes_reportes')
        .delete()
        .eq('id', id);
      if (error) throw error;

      setReportes(prev => {
        const atualizada = prev.filter(r => r.id !== id);
        const pendentes = atualizada.filter(r => !r.status || r.status === 'pendente').length;
        if (onAtualizarContagem) onAtualizarContagem(pendentes);
        return atualizada;
      });
    } catch (err) {
      alert('Erro ao excluir reporte: ' + err.message);
    }
  };

  const copiarSql = () => {
    navigator.clipboard.writeText(SQL_TABELA_REPORTES).then(() => {
      setSqlCopiado(true);
      setTimeout(() => setSqlCopiado(false), 2500);
    });
  };

  const reportesFiltrados = reportes.filter(r => {
    const st = r.status || 'pendente';
    if (filtroStatus === 'todos') return true;
    return st === filtroStatus;
  });

  const qtdPendentes = reportes.filter(r => !r.status || r.status === 'pendente').length;
  const qtdResolvidos = reportes.filter(r => r.status === 'resolvido').length;

  return (
    <div
      onClick={onFechar}
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.82)', zIndex: 9999,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        backdropFilter: 'blur(4px)', padding: '16px'
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          backgroundColor: '#1E1E24',
          border: '1px solid rgba(255, 152, 0, 0.45)',
          borderRadius: '16px',
          padding: '26px',
          maxWidth: '820px',
          width: '100%',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          color: '#FFF',
          boxShadow: '0 24px 64px rgba(0,0,0,0.9)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3 style={{ margin: 0, fontSize: '19px', display: 'flex', alignItems: 'center', gap: '8px', color: '#FFB74D' }}>
            <span>🚩</span> Erros Reportados pelos Alunos
          </h3>
          <button
            onClick={onFechar}
            style={{ background: 'none', border: 'none', color: '#888', cursor: 'pointer', fontSize: '20px' }}
          >
            ✕
          </button>
        </div>

        {tabelaNaoExiste ? (
          <div style={{
            backgroundColor: '#141419', border: '1px solid #FF9800', borderRadius: '10px',
            padding: '18px', overflowY: 'auto'
          }}>
            <p style={{ margin: '0 0 10px', color: '#FFB74D', fontWeight: 'bold', fontSize: '14px' }}>
              ⚠️ Tabela <code>questoes_reportes</code> ainda não criada no Supabase
            </p>
            <p style={{ margin: '0 0 12px', color: '#CCC', fontSize: '13px', lineHeight: '1.5' }}>
              Execute o SQL abaixo uma única vez no <strong>SQL Editor</strong> do seu painel Supabase para ativar o salvamento e gerenciamento dos erros reportados:
            </p>
            <pre style={{
              backgroundColor: '#0A0A0D', padding: '12px', borderRadius: '8px', border: '1px solid #333',
              color: '#81C784', fontSize: '12px', overflowX: 'auto', margin: '0 0 14px'
            }}>
              {SQL_TABELA_REPORTES}
            </pre>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={copiarSql}
                style={{ backgroundColor: '#2196F3', color: '#FFF', border: 'none', padding: '9px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px' }}
              >
                {sqlCopiado ? '✓ SQL Copiado!' : '📋 Copiar SQL'}
              </button>
              <button
                onClick={carregarReportes}
                style={{ backgroundColor: '#333', color: '#FFF', border: '1px solid #555', padding: '9px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px' }}
              >
                🔄 Verificar Novamente
              </button>
            </div>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
              {[
                { id: 'pendente', label: `Pendentes (${qtdPendentes})`, cor: '#FF9800' },
                { id: 'resolvido', label: `Resolvidos (${qtdResolvidos})`, cor: '#4CAF50' },
                { id: 'todos', label: `Todos (${reportes.length})`, cor: '#2196F3' }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setFiltroStatus(tab.id)}
                  style={{
                    backgroundColor: filtroStatus === tab.id ? tab.cor : '#141419',
                    color: filtroStatus === tab.id ? (tab.id === 'pendente' ? '#000' : '#FFF') : '#AAA',
                    border: `1px solid ${filtroStatus === tab.id ? tab.cor : '#333'}`,
                    padding: '6px 14px',
                    borderRadius: '20px',
                    cursor: 'pointer',
                    fontSize: '12px',
                    fontWeight: 'bold'
                  }}
                >
                  {tab.label}
                </button>
              ))}
              <button
                onClick={carregarReportes}
                style={{
                  marginLeft: 'auto', backgroundColor: '#141419', border: '1px solid #444',
                  color: '#CCC', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px'
                }}
              >
                🔄 Atualizar
              </button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', paddingRight: '4px' }}>
              {loading ? (
                <p style={{ color: '#888', textAlign: 'center', padding: '32px' }}>Carregando reportes...</p>
              ) : reportesFiltrados.length === 0 ? (
                <p style={{ color: '#888', textAlign: 'center', padding: '32px' }}>
                  Nenhum reporte {filtroStatus === 'todos' ? '' : filtroStatus} encontrado.
                </p>
              ) : (
                reportesFiltrados.map(rep => {
                  const q = questoesMap[rep.questao_id];
                  const isPendente = !rep.status || rep.status === 'pendente';
                  const displayId = rep.questao_id ? `PC-${rep.questao_id.substring(0, 6).toUpperCase()}` : '—';

                  return (
                    <div
                      key={rep.id}
                      style={{
                        backgroundColor: '#141419',
                        border: `1px solid ${isPendente ? 'rgba(255, 152, 0, 0.35)' : 'rgba(76, 175, 80, 0.3)'}`,
                        borderRadius: '10px',
                        padding: '14px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{
                            fontFamily: 'monospace', fontSize: '12px', fontWeight: 'bold',
                            backgroundColor: '#252530', color: '#7eb8f7', padding: '3px 8px', borderRadius: '4px'
                          }}>
                            {displayId}
                          </span>
                          <span style={{
                            fontSize: '11px', fontWeight: 'bold', padding: '3px 8px', borderRadius: '12px',
                            backgroundColor: isPendente ? 'rgba(255, 152, 0, 0.15)' : 'rgba(76, 175, 80, 0.15)',
                            color: isPendente ? '#FFB74D' : '#81C784'
                          }}>
                            {rep.motivo}
                          </span>
                          <span style={{ fontSize: '11px', color: '#888' }}>
                            {rep.user_email || 'Aluno'} • {rep.created_at ? new Date(rep.created_at).toLocaleString('pt-BR') : ''}
                          </span>
                        </div>
                        <span style={{
                          fontSize: '11px', fontWeight: 'bold',
                          color: isPendente ? '#FFB74D' : '#81C784'
                        }}>
                          {isPendente ? '⏳ Pendente' : '✅ Resolvido'}
                        </span>
                      </div>

                      {q && (
                        <div style={{
                          fontSize: '12px', color: '#AAA', marginBottom: '8px',
                          padding: '8px 10px', backgroundColor: '#1A1A22', borderRadius: '6px', borderLeft: '3px solid #2196F3'
                        }}>
                          <div style={{ color: '#90CAF9', fontWeight: '600', marginBottom: '3px' }}>
                            {[q.disciplina, q.banca, q.ano].filter(Boolean).join(' • ')} (Gab: {q.gabarito})
                          </div>
                          <div>{q.enunciado ? q.enunciado.replace(/\[IMG:(.+?)\]/g, '').substring(0, 140) + (q.enunciado.length > 140 ? '...' : '') : ''}</div>
                        </div>
                      )}

                      <div style={{
                        fontSize: '13px', color: '#FFF', lineHeight: '1.5', whiteSpace: 'pre-wrap',
                        padding: '8px 10px', backgroundColor: '#1F1F27', borderRadius: '6px', marginBottom: '10px'
                      }}>
                        {rep.comentario}
                      </div>

                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {q && (
                          <button
                            onClick={() => {
                              onEditarQuestao(q);
                              onFechar();
                            }}
                            style={{
                              backgroundColor: '#2196F3', color: '#FFF', border: 'none',
                              padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold'
                            }}
                          >
                            ✏️ Editar Questão
                          </button>
                        )}
                        <button
                          onClick={() => alterarStatus(rep.id, isPendente ? 'resolvido' : 'pendente')}
                          style={{
                            backgroundColor: isPendente ? '#4CAF50' : '#555',
                            color: '#FFF', border: 'none',
                            padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold'
                          }}
                        >
                          {isPendente ? '✅ Marcar como Resolvido' : '↩ Reabrir'}
                        </button>
                        <button
                          onClick={() => excluirReporte(rep.id)}
                          style={{
                            backgroundColor: 'rgba(244, 67, 54, 0.15)', color: '#FF8A80',
                            border: '1px solid rgba(244, 67, 54, 0.35)',
                            padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold'
                          }}
                        >
                          🗑️ Excluir
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
