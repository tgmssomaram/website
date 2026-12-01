import { isAuthenticated } from '../auth.js';

export default async function handler(req, res) {
  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized' });

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  return res.status(400).json({
    error: 'The password is managed in Vercel. Change ADMIN_PASSWORD (12+ characters) in the project environment variables, then redeploy.'
  });
}
