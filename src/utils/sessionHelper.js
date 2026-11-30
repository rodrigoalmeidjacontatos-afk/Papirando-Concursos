// Utilitário para gerenciar identificadores de dispositivo e sessões
export function getOrCreateDeviceId() {
  try {
    let id = localStorage.getItem('papirando_device_id');
    if (!id) {
      id = 'dev_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now();
      localStorage.setItem('papirando_device_id', id);
    }
    return id;
  } catch (e) {
    return 'dev_temp_' + Math.random().toString(36).substring(2, 9);
  }
}

export function getDeviceInfo() {
  const ua = navigator.userAgent;
  let tipo = 'Computador';
  if (/iPad|tablet/i.test(ua)) tipo = 'Tablet';
  else if (/Mobile|Android|iPhone/i.test(ua)) tipo = 'Celular';

  let navegador = 'Navegador';
  if (/Chrome/i.test(ua) && !/Edg/i.test(ua)) navegador = 'Chrome';
  else if (/Edg/i.test(ua)) navegador = 'Edge';
  else if (/Firefox/i.test(ua)) navegador = 'Firefox';
  else if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) navegador = 'Safari';

  return `${tipo} (${navegador})`;
}
