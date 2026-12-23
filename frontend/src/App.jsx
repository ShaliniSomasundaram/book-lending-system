import { useEffect, useState } from 'react';
import { getHealth } from './api.js';

export default function App() {
  const [apiStatus, setApiStatus] = useState('Checking backend…');

  useEffect(() => {
    getHealth()
      .then((data) => setApiStatus(data.message))
      .catch(() => setApiStatus('Backend unavailable. Start the backend on port 3000.'));
  }, []);

  return (
    <main>
      <h1>Book Lending Management</h1>
      <p>The React frontend is running.</p>
      <p>Backend status: {apiStatus}</p>
    </main>
  );
}
