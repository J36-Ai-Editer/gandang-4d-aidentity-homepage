import { defineConfig } from 'vite';

const authProxy = { '/api/v1/auth': {target: 'http://127.0.0.1:8000', cookieDomainRewrite: ''} };

export default defineConfig(({mode})=>({
  base: './',
  plugins: mode==='art-preview'?[{
    name:'village-art-title',
    transformIndexHtml(html){return html.replaceAll('간당간당4D ver.2','간당간당4D · 장터와 연못');},
  }]:[],
  server: { proxy: authProxy },
  preview: { proxy: authProxy },
  build: {
    target: 'es2022',
    assetsInlineLimit: mode==='art-preview' ? 0 : undefined,
    rolldownOptions: { input: mode==='art-preview'?{game:'index.html'}:{game:'index.html',login:'login.html'} }
  }
}));
