import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';

export const SQL_TABELA_COMENTARIOS = `CREATE TABLE IF NOT EXISTS public.questoes_comentarios (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  questao_id uuid NOT NULL,
  user_id uuid,
  user_email text,
  user_name text NOT NULL,
  user_avatar text,
  comentario text NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.questoes_comentarios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios autenticados podem ler comentarios"
  ON public.questoes_comentarios FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Usuarios autenticados podem comentar"
  ON public.questoes_comentarios FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Autor ou admin pode excluir comentario"
  ON public.questoes_comentarios FOR DELETE
  TO authenticated
  USING (
    auth.uid() = user_id
    OR lower(user_email) = lower(auth.jwt() ->> 'email')
    OR (auth.jwt() ->> 'email') ILIKE '%rodrigoalmeidja%'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_admin = true
    )
  );`;

export function AvatarUsuario({ nome, avatar, size = 34 }) {
  const [imgErro, setImgErro] = useState(false);
  const inicial = (nome || 'A').trim().charAt(0).toUpperCase();
  const ehImagem = !imgErro && typeof avatar === 'string' && (avatar.startsWith('http') || avatar.startsWith('data:'));
  const ehEmoji = typeof avatar === 'string' && avatar.trim() !== '' && !avatar.startsWith('http') && !avatar.startsWith('data:');

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        backgroundColor: '#2B2B38',
        border: '1px solid #444',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        flexShrink: 0,
        color: '#90CAF9',
        fontWeight: 'bold',
        fontSize: Math.round(size * 0.44)
      }}
    >
      {ehImagem ? (
        <img
          src={avatar}
          alt={nome || 'Avatar'}
          onError={() => setImgErro(true)}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      ) : ehEmoji ? (
        <span style={{ fontSize: Math.round(size * 0.56), lineHeight: 1 }}>{avatar}</span>
      ) : (
        <span>{inicial}</span>
      )}
    </div>
  );
}

export default function QuestaoComentarios({ questaoId, aberto, onContagemAtualizada }) {
  const { user, userName, avatarUrl, isAdmin } = useAuth();

  const [comentarios, setComentarios] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [novoComentario, setNovoComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [excluindoId, setExcluindoId] = useState(null);
  const textareaRef = useRef(null);

  const nomeAtual =
    (userName && userName !== 'Aluno' ? userName : null) ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.user_metadata?.nome ||
    (user?.email ? user.email.split('@')[0] : 'Aluno');

  const avatarAtual =
    avatarUrl ||
    user?.user_metadata?.avatar_url ||
    user?.user_metadata?.picture ||
    null;

  // Carrega contagem inicial leve quando muda a questão
  useEffect(() => {
    let ativo = true;
    (async () => {
      try {
        const { count, error: countErr } = await supabase
          .from('questoes_comentarios')
          .select('id', { count: 'exact', head: true })
          .eq('questao_id', questaoId);
        if (ativo && !countErr && typeof count === 'number' && onContagemAtualizada) {
          onContagemAtualizada(count);
        }
      } catch (e) {}
    })();
    return () => { ativo = false; };
  }, [questaoId, onContagemAtualizada]);

  const carregarComentarios = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const { data, error: fetchErr } = await supabase
        .from('questoes_comentarios')
        .select('*')
        .eq('questao_id', questaoId)
        .order('created_at', { ascending: false });

      if (fetchErr) {
        const msg = String(fetchErr.message || '');
        if (fetchErr.code === 'PGRST205' || fetchErr.code === '42P01' || msg.includes('questoes_comentarios')) {
          setErro('Tabela de comentários ainda não configurada no banco de dados.');
          return;
        }
        throw fetchErr;
      }

      const lista = data || [];
      setComentarios(lista);
      if (onContagemAtualizada) onContagemAtualizada(lista.length);
    } catch (err) {
      console.error('Erro ao carregar comentários:', err);
      setErro('Não foi possível carregar os comentários.');
    } finally {
      setCarregando(false);
    }
  }, [questaoId, onContagemAtualizada]);

  useEffect(() => {
    if (aberto) {
      carregarComentarios();
    }
  }, [aberto, carregarComentarios]);

  if (!aberto) return null;

  const enviarComentario = async (e) => {
    e.preventDefault();
    if (!user?.email) {
      setErro('Faça login para comentar nesta questão.');
      return;
    }
    const texto = novoComentario.trim();
    if (!texto) {
      setErro('Escreva um comentário antes de publicar.');
      return;
    }

    setEnviando(true);
    setErro('');
    try {
      const { data, error: insertErr } = await supabase
        .from('questoes_comentarios')
        .insert([{
          questao_id: questaoId,
          user_id: user.id || null,
          user_email: user.email,
          user_name: nomeAtual,
          user_avatar: avatarAtual,
          comentario: texto
        }])
        .select()
        .single();

      if (insertErr) {
        const msg = String(insertErr.message || '');
        if (insertErr.code === 'PGRST205' || insertErr.code === '42P01' || msg.includes('questoes_comentarios')) {
          setErro('Tabela de comentários ainda não configurada no banco de dados.');
        } else {
          setErro('Erro ao publicar comentário: ' + msg);
        }
        return;
      }

      setNovoComentario('');
      setComentarios(prev => {
        const atualizada = [data, ...prev];
        if (onContagemAtualizada) onContagemAtualizada(atualizada.length);
        return atualizada;
      });
    } catch (err) {
      console.error('Erro ao publicar comentário:', err);
      setErro('Não foi possível publicar o comentário.');
    } finally {
      setEnviando(false);
    }
  };

  const excluirComentario = async (comentarioObj) => {
    if (!window.confirm('Tem certeza que deseja excluir este comentário?')) return;
    setExcluindoId(comentarioObj.id);
    try {
      const { error: delErr } = await supabase
        .from('questoes_comentarios')
        .delete()
        .eq('id', comentarioObj.id);

      if (delErr) throw delErr;

      setComentarios(prev => {
        const atualizada = prev.filter(c => c.id !== comentarioObj.id);
        if (onContagemAtualizada) onContagemAtualizada(atualizada.length);
        return atualizada;
      });
    } catch (err) {
      alert('Erro ao excluir comentário: ' + (err.message || err));
    } finally {
      setExcluindoId(null);
    }
  };

  const responderUsuario = (nomeAutor) => {
    const prefixo = `@${nomeAutor} `;
    setNovoComentario(prev => (prev.startsWith(prefixo) ? prev : `${prefixo}${prev}`));
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  return (
    <div
      style={{
        margin: '0 20px 20px',
        backgroundColor: '#191920',
        padding: '18px 20px',
        borderRadius: '10px',
        border: '1px solid #2F2F3B',
        borderLeft: '4px solid #90CAF9'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
        <h4 style={{ margin: 0, color: '#90CAF9', fontSize: '15px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>💬</span> Comentários e Explicações dos Alunos ({comentarios.length})
        </h4>
        <button
          type="button"
          onClick={carregarComentarios}
          style={{
            background: 'none', border: '1px solid #3A3A48', color: '#AAA',
            padding: '4px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '11px'
          }}
        >
          🔄 Atualizar
        </button>
      </div>

      {/* Formulário de Novo Comentário */}
      <form onSubmit={enviarComentario} style={{ marginBottom: '18px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
          <AvatarUsuario nome={nomeAtual} avatar={avatarAtual} size={36} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '12px', color: '#AAA', marginBottom: '6px' }}>
              Comentando como <strong style={{ color: '#FFF' }}>{nomeAtual}</strong>
            </div>
            <textarea
              ref={textareaRef}
              value={novoComentario}
              onChange={e => setNovoComentario(e.target.value)}
              placeholder="Compartilhe sua explicação, macete ou tire dúvidas com outros alunos..."
              rows={3}
              style={{
                width: '100%', padding: '10px 12px', borderRadius: '8px',
                border: '1px solid #3A3A48', backgroundColor: '#121217', color: '#FFF',
                fontSize: '13px', resize: 'vertical', boxSizing: 'border-box',
                outline: 'none', lineHeight: '1.5'
              }}
            />
            {erro && (
              <div style={{ marginTop: '8px', color: '#FF8A80', fontSize: '12px' }}>
                {erro}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
              <button
                type="submit"
                disabled={enviando || !novoComentario.trim()}
                style={{
                  backgroundColor: '#2196F3',
                  color: '#FFF',
                  border: 'none',
                  padding: '8px 18px',
                  borderRadius: '8px',
                  cursor: (enviando || !novoComentario.trim()) ? 'not-allowed' : 'pointer',
                  fontSize: '13px',
                  fontWeight: 'bold',
                  opacity: (enviando || !novoComentario.trim()) ? 0.6 : 1
                }}
              >
                {enviando ? 'Publicando...' : 'Publicar Comentário'}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Lista de Comentários */}
      {carregando ? (
        <p style={{ color: '#888', fontSize: '13px', textAlign: 'center', padding: '16px 0' }}>
          Carregando comentários...
        </p>
      ) : comentarios.length === 0 ? (
        <p style={{ color: '#777', fontSize: '13px', textAlign: 'center', padding: '14px 0', margin: 0 }}>
          Nenhum comentário ainda. Seja o primeiro a explicar ou comentar esta questão!
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {comentarios.map(c => {
            const ehAutor =
              (user?.id && c.user_id && c.user_id === user.id) ||
              (user?.email && c.user_email && c.user_email.toLowerCase() === user.email.toLowerCase());
            const podeExcluir = isAdmin || ehAutor;

            return (
              <div
                key={c.id}
                style={{
                  display: 'flex',
                  gap: '12px',
                  padding: '12px 14px',
                  backgroundColor: '#22222B',
                  borderRadius: '8px',
                  border: '1px solid #2E2E3A'
                }}
              >
                <AvatarUsuario nome={c.user_name} avatar={c.user_avatar} size={36} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong style={{ color: '#FFF', fontSize: '13px' }}>{c.user_name || 'Aluno'}</strong>
                      {c.created_at && (
                        <span style={{ color: '#777', fontSize: '11px' }}>
                          {new Date(c.created_at).toLocaleString('pt-BR')}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => responderUsuario(c.user_name || 'Aluno')}
                        style={{
                          background: 'none', border: 'none', color: '#90CAF9',
                          cursor: 'pointer', fontSize: '11px', fontWeight: '600', padding: '2px 4px'
                        }}
                        title={`Responder a ${c.user_name || 'Aluno'}`}
                      >
                        ↩ Responder
                      </button>

                      {podeExcluir && (
                        <button
                          type="button"
                          disabled={excluindoId === c.id}
                          onClick={() => excluirComentario(c)}
                          style={{
                            backgroundColor: 'rgba(244, 67, 54, 0.12)',
                            border: '1px solid rgba(244, 67, 54, 0.35)',
                            color: '#FF8A80',
                            borderRadius: '6px',
                            cursor: excluindoId === c.id ? 'not-allowed' : 'pointer',
                            fontSize: '11px',
                            fontWeight: '600',
                            padding: '3px 8px'
                          }}
                          title={isAdmin && !ehAutor ? 'Excluir comentário como Administrador' : 'Excluir meu comentário'}
                        >
                          {excluindoId === c.id ? 'Excluindo...' : '🗑️ Excluir'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div style={{ color: '#E0E0E0', fontSize: '13.5px', lineHeight: '1.55', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                    {c.comentario}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
