import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../services/supabase';
import { AvatarUsuario, SQL_TABELA_COMENTARIOS } from './QuestaoComentarios';

export default function AdminComentariosQuestoes({ aberto, onFechar, onEditarQuestao, onAtualizarContagem }) {
  const [comentarios, setComentarios] = useState([]);
  const [questoesMap, setQuestoesMap] = useState({});
  const [loading, setLoading] = useState(false);
  const [busca, setBusca] = useState('');
  const [tabelaNaoExiste, setTabelaNaoExiste] = useState(false);
  const [sqlCopiado, setSqlCopiado] = useState(false);
  const [excluindoId, setExcluindoId] = useState(null);

  const carregarComentarios = useCallback(async () => {
    setLoading(true);
    setTabelaNaoExiste(false);
    try {
      const { data, error } = await supabase
        .from('questoes_comentarios')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);

      if (error) {
        const msg = String(error.message || '');
        if (error.code === 'PGRST205' || error.code === '42P01' || msg.includes('questoes_comentarios')) {
          setTabelaNaoExiste(true);
          setComentarios([]);
          if (onAtualizarContagem) onAtualizarContagem(0);
          return;
        }
        throw error;
      }

      const lista = data || [];
      setComentarios(lista);
      if (onAtualizarContagem) onAtualizarContagem(lista.length);

      const qIds = [...new Set(lista.map(c => c.questao_id).filter(Boolean))];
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
      console.error('Erro ao carregar comentários:', err);
      alert('Erro ao carregar comentários: ' + (err.message || err));
    } finally {
      setLoading(false);
    }
  }, [onAtualizarContagem]);

  useEffect(() => {
    if (aberto) {
      carregarComentarios();
    }
  }, [aberto, carregarComentarios]);

  if (!aberto) return null;

  const excluirComentario = async (id) => {
    if (!window.confirm('Excluir este comentário permanentemente?')) return;
    setExcluindoId(id);
    try {
      const { error } = await supabase
        .from('questoes_comentarios')
        .delete()
        .eq('id', id);
      if (error) throw error;

      setComentarios(prev => {
        const atualizada = prev.filter(c => c.id !== id);
        if (onAtualizarContagem) onAtualizarContagem(atualizada.length);
        return atualizada;
      });
    } catch (err) {
      alert('Erro ao excluir comentário: ' + (err.message || err));
    } finally {
      setExcluindoId(null);
    }
  };

  const copiarSql = () => {
    navigator.clipboard.writeText(SQL_TABELA_COMENTARIOS).then(() => {
      setSqlCopiado(true);
      setTimeout(() => setSqlCopiado(false), 2500);
    });
  };

  const termo = busca.trim().toLowerCase();
  const comentariosFiltrados = comentarios.filter(c => {
    if (!termo) return true;
    const displayId = c.questao_id ? `pc-${c.questao_id.substring(0, 6).toLowerCase()}` : '';
    return (
      (c.user_name || '').toLowerCase().includes(termo) ||
      (c.user_email || '').toLowerCase().includes(termo) ||
      (c.comentario || '').toLowerCase().includes(termo) ||
      displayId.includes(termo)
    );
  });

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
          border: '1px solid rgba(33, 150, 243, 0.45)',
          borderRadius: '16px',
          padding: '26px',
          maxWidth: '840px',
          width: '100%',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          color: '#FFF',
          boxShadow: '0 24px 64px rgba(0,0,0,0.9)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3 style={{ margin: 0, fontSize: '19px', display: 'flex', alignItems: 'center', gap: '8px', color: '#90CAF9' }}>
            <span>💬</span> Moderação de Comentários dos Alunos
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
            backgroundColor: '#141419', border: '1px solid #2196F3', borderRadius: '10px',
            padding: '18px', overflowY: 'auto'
          }}>
            <p style={{ margin: '0 0 10px', color: '#90CAF9', fontWeight: 'bold', fontSize: '14px' }}>
              ⚠️ Tabela <code>questoes_comentarios</code> ainda não criada no Supabase
            </p>
            <p style={{ margin: '0 0 12px', color: '#CCC', fontSize: '13px', lineHeight: '1.5' }}>
              Execute o SQL abaixo uma única vez no <strong>SQL Editor</strong> do seu painel Supabase para ativar os comentários entre os alunos:
            </p>
            <pre style={{
              backgroundColor: '#0A0A0D', padding: '12px', borderRadius: '8px', border: '1px solid #333',
              color: '#81C784', fontSize: '12px', overflowX: 'auto', margin: '0 0 14px'
            }}>
              {SQL_TABELA_COMENTARIOS}
            </pre>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={copiarSql}
                style={{ backgroundColor: '#2196F3', color: '#FFF', border: 'none', padding: '9px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px' }}
              >
                {sqlCopiado ? '✓ SQL Copiado!' : '📋 Copiar SQL'}
              </button>
              <button
                onClick={carregarComentarios}
                style={{ backgroundColor: '#333', color: '#FFF', border: '1px solid #555', padding: '9px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px' }}
              >
                🔄 Verificar Novamente
              </button>
            </div>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                placeholder="🔍 Buscar por nome, e-mail, texto ou PC-XXXXXX..."
                value={busca}
                onChange={e => setBusca(e.target.value)}
                style={{
                  flex: 1, minWidth: '220px', padding: '9px 12px', borderRadius: '8px',
                  border: '1px solid #444', backgroundColor: '#141419', color: '#FFF', fontSize: '13px', outline: 'none'
                }}
              />
              <button
                onClick={carregarComentarios}
                style={{
                  backgroundColor: '#141419', border: '1px solid #444',
                  color: '#CCC', padding: '8px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: '600'
                }}
              >
                🔄 Atualizar ({comentarios.length})
              </button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', paddingRight: '4px' }}>
              {loading ? (
                <p style={{ color: '#888', textAlign: 'center', padding: '32px' }}>Carregando comentários...</p>
              ) : comentariosFiltrados.length === 0 ? (
                <p style={{ color: '#888', textAlign: 'center', padding: '32px' }}>
                  Nenhum comentário encontrado.
                </p>
              ) : (
                comentariosFiltrados.map(c => {
                  const q = questoesMap[c.questao_id];
                  const displayId = c.questao_id ? `PC-${c.questao_id.substring(0, 6).toUpperCase()}` : '—';

                  return (
                    <div
                      key={c.id}
                      style={{
                        backgroundColor: '#141419',
                        border: '1px solid #2E2E3A',
                        borderRadius: '10px',
                        padding: '14px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <AvatarUsuario nome={c.user_name} avatar={c.user_avatar} size={34} />
                          <div>
                            <div style={{ fontWeight: 'bold', fontSize: '13px', color: '#FFF' }}>
                              {c.user_name || 'Aluno'}
                            </div>
                            <div style={{ fontSize: '11px', color: '#888' }}>
                              {c.user_email} • {c.created_at ? new Date(c.created_at).toLocaleString('pt-BR') : ''}
                            </div>
                          </div>
                        </div>

                        <span style={{
                          fontFamily: 'monospace', fontSize: '11px', fontWeight: 'bold',
                          backgroundColor: '#252530', color: '#7eb8f7', padding: '3px 8px', borderRadius: '4px'
                        }}>
                          {displayId}
                        </span>
                      </div>

                      {q && (
                        <div style={{
                          fontSize: '12px', color: '#AAA', marginBottom: '8px',
                          padding: '6px 10px', backgroundColor: '#1A1A22', borderRadius: '6px', borderLeft: '3px solid #2196F3'
                        }}>
                          <strong style={{ color: '#90CAF9' }}>{[q.disciplina, q.banca, q.ano].filter(Boolean).join(' • ')}:</strong>{' '}
                          {q.enunciado ? q.enunciado.replace(/\[IMG:(.+?)\]/g, '').substring(0, 110) + (q.enunciado.length > 110 ? '...' : '') : ''}
                        </div>
                      )}

                      <div style={{
                        fontSize: '13px', color: '#EEE', lineHeight: '1.5', whiteSpace: 'pre-wrap',
                        padding: '10px 12px', backgroundColor: '#1F1F27', borderRadius: '6px', marginBottom: '10px'
                      }}>
                        {c.comentario}
                      </div>

                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {q && onEditarQuestao && (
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
                            ✏️ Ver / Editar Questão
                          </button>
                        )}
                        <button
                          disabled={excluindoId === c.id}
                          onClick={() => excluirComentario(c.id)}
                          style={{
                            backgroundColor: 'rgba(244, 67, 54, 0.15)', color: '#FF8A80',
                            border: '1px solid rgba(244, 67, 54, 0.4)',
                            padding: '6px 12px', borderRadius: '6px',
                            cursor: excluindoId === c.id ? 'not-allowed' : 'pointer',
                            fontSize: '12px', fontWeight: 'bold'
                          }}
                        >
                          {excluindoId === c.id ? 'Excluindo...' : '🗑️ Excluir Comentário'}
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
