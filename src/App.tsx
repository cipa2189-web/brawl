// BrawlGame — Landing page (actual game runs via server.js → public/index.html)
// В режиме production используем server.js, здесь показываем заглушку
export default function App() {
  return (
    <div style={{
      width: '100vw',
      height: '100vh',
      overflow: 'hidden',
      background: '#0d0720',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'column',
      gap: '1.5rem',
      fontFamily: "'Segoe UI', system-ui, sans-serif",
      color: 'white',
      padding: '2rem',
      textAlign: 'center',
    }}>
      <div style={{ fontSize: '5rem', filter: 'drop-shadow(0 0 20px rgba(231,76,60,0.8))' }}>⚔️</div>
      
      <h1 style={{
        fontSize: 'clamp(2rem, 8vw, 4rem)',
        fontWeight: 900,
        margin: 0,
        letterSpacing: '0.05em',
        background: 'linear-gradient(135deg, #f39c12 0%, #e74c3c 50%, #9b59b6 100%)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        backgroundClip: 'text',
        filter: 'drop-shadow(0 0 30px rgba(243,156,18,0.5))',
      }}>
        BRAWLGAME
      </h1>

      <p style={{
        color: 'rgba(255,255,255,0.6)',
        fontSize: '1.1rem',
        maxWidth: '500px',
        lineHeight: 1.6,
        margin: 0,
      }}>
        🎮 Многопользовательская браузерная игра в стиле Brawl Stars
      </p>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(2, 1fr)',
        gap: '1rem',
        maxWidth: '500px',
        width: '100%',
      }}>
        {[
          { icon: '💎', title: 'Gem Grab', desc: '3v3 командный режим' },
          { icon: '💀', title: 'Showdown', desc: 'Королевская битва 6 игроков' },
          { icon: '🛡️', title: '4 персонажа', desc: 'Танк, Стрелок, Снайпер, Целитель' },
          { icon: '⚡', title: 'Real-time', desc: 'Socket.IO мультиплеер' },
        ].map((f, i) => (
          <div key={i} style={{
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '12px',
            padding: '1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.3rem',
          }}>
            <div style={{ fontSize: '1.5rem' }}>{f.icon}</div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{f.title}</div>
            <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.75rem' }}>{f.desc}</div>
          </div>
        ))}
      </div>

      <div style={{
        background: 'rgba(255,255,255,0.04)',
        border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: '12px',
        padding: '1.25rem 2rem',
        maxWidth: '500px',
        width: '100%',
      }}>
        <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.8rem', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
          🚀 Запуск сервера
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          {[
            'npm install',
            'node server.js',
            'Открыть http://localhost:3000',
          ].map((cmd, i) => (
            <div key={i} style={{
              background: 'rgba(0,0,0,0.4)',
              borderRadius: '6px',
              padding: '0.4rem 0.75rem',
              fontFamily: 'monospace',
              fontSize: '0.85rem',
              color: i === 2 ? '#f39c12' : '#7ec8e3',
              textAlign: 'left',
            }}>
              {i < 2 ? '$ ' : '→ '}{cmd}
            </div>
          ))}
        </div>
      </div>

      <p style={{ color: 'rgba(255,255,255,0.2)', fontSize: '0.7rem' }}>
        Деплой на Render.com через render.yaml • Free tier compatible
      </p>
    </div>
  )
}
