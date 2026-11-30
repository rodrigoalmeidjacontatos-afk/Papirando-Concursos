import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

/**
 * PlanProtectedRoute — protege rotas que exigem usuário autenticado
 * com plano médio ou premium.
 *
 * Fluxo:
 *  1. Aguarda authLoading (evita redirect incorreto durante F5/reload)
 *  2. Sem usuário → redireciona para /login preservando a URL de origem
 *  3. Usuário com plano básico → redireciona para /planos para upgrade
 *  4. Usuário com médio ou premium → renderiza normalmente
 */

const PLANOS_COM_ACESSO = ['medio', 'premium'];

export default function PlanProtectedRoute({ children }) {
  const { user, authLoading, planoUsuario } = useAuth();
  const location = useLocation();

  // Ainda determinando sessão/plano — aguarda sem redirecionar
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

  // Sem sessão → vai para login, preserva a URL de origem
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Logado mas sem plano suficiente → vai para /planos
  if (!PLANOS_COM_ACESSO.includes(planoUsuario)) {
    return <Navigate to="/planos" replace />;
  }

  return children;
}
