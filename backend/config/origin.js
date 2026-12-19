const isTrustedOrigin = (origin) => {
  if (!origin) return true;
  const frontend = process.env.FRONTEND_URL?.trim().replace(/\/+$/, '');
  if (frontend && origin === frontend) return true;
  if (process.env.RENDER === 'true' &&
      process.env.RENDER_EXTERNAL_HOSTNAME === 'cv-screaning-implementation-s10y.onrender.com' &&
      origin === 'https://cv-screaning-implementation.vercel.app') return true;
  try {
    const { hostname, port } = new URL(origin);
    return ['localhost', '127.0.0.1', '0.0.0.0'].includes(hostname) && (port === '' || /^\d+$/.test(port));
  } catch {
    return false;
  }
};

module.exports = isTrustedOrigin;
