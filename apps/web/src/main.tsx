import React from 'react';
import ReactDOM from 'react-dom/client';
import { AppProvider } from './state/AppContext';
import { useRoute, navigate } from './lib/router';
import { formatUnits, kindMeta } from './lib/format';
import { useApp } from './state/AppContext';

const root = ReactDOM.createRoot(document.getElementById('root')!);

function App() {
  const { config, configError, wallet, hasWallet, createWallet, disconnectWallet, refreshBalance, toast } = useApp();
  const route = useRoute();

  // Show error banner when config loading fails
  const showError = !config && configError && !configError.includes('Loading');

  return React.createElement('div', null,
    React.createElement('header', { style: { padding: '1rem 1rem 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
      React.createElement('div', { style: { fontWeight: 600 } }, 'OrbitPay'),
      showError && React.createElement('span', { style: { color: '#ef4444', fontSize: '0.75rem' } }, configError),
      config && config.botUsername && React.createElement('a', { href: `https://t.me/${config.botUsername}`, style: { color: 'inherit' } }, 'Bot')
    ),
    React.createElement('main', { style: { maxWidth: '460px', margin: '0 auto', padding: '1rem' } },
      React.createElement('section', { style: { marginBottom: '2rem' } },
        React.createElement('h2', null, route.name.replace(/-/g, ' '))
      )
    ),
    React.createElement('footer', { style: { position: 'sticky', bottom: 0, background: 'white', padding: '0.5rem', display: 'flex', justifyContent: 'center', gap: '0.5rem', borderTop: '1px solid #e0e0e0' } },
      ['home', 'send', 'receive', 'activity'].map((t) =>
        React.createElement('button', {
          key: t,
          style: {
            background: 'none', border: 'none', color: route.name === t ? '#3b82f6' : '#666',
            cursor: 'pointer', fontSize: '0.875rem', fontWeight: route.name === t ? 500 : 400,
          },
          onClick: () => navigate(t),
        }, t)
      )
    )
  );
}

root.render(React.createElement(AppProvider, null,
  React.createElement(App, null)
));