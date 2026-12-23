const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

export async function getHealth() {
  const response = await fetch(`${API_BASE_URL}/health`);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Could not reach the backend');
  }

  return data;
}
