import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

/**
 * ProtectedRoute — protege rotas que exigem usuário autenticado.
 *
 * - Enquanto o AuthContext ainda está carregando a sessão, exibe uma tela
 *   de espera mínima (evita flash de redirecionamento indevido).
 * - Se não há usuário autenticado, redireciona para /login preservando a
 *   URL de origem, para que após o login o usuário volte para onde estava.
 * - Se o usuário está autenticado, renderiza normalmente.
 */
export default function ProtectedRoute({ children }) {
  const { user, authLoading } = useAuth();
  const location = useLocation();

  // Ainda determinando a sessão — aguarda sem redirecionar
  if (authLoading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          backgroundColor: '#0A0A0A',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            width: 36,
            height: 36,
            border: '3px solid #333',
            borderTop: '3px solid #E50914',
            borderRadius: '50%',
            animation: 'spin 0.8s linear infinite',
          }}
        />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // Sem sessão → redireciona para login, preserva a rota de origem
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
