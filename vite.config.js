import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { defineConfig } from 'vite';

// 프로젝트가 OneDrive 폴더에 있어서, 동기화가 파일을 건드리기만 해도(내용 변화 없음)
// Vite가 변경으로 감지해 페이지를 새로고침한다. 내용이 실제로 바뀐 경우에만 갱신한다.
function ignoreUnchangedFiles() {
  const hashes = new Map();
  const hashOf = async (file) => {
    try {
      return createHash('sha1').update(await readFile(file)).digest('hex');
    } catch {
      return null; // 삭제·이동 등은 그대로 처리
    }
  };
  return {
    name: 'ignore-unchanged-files',
    apply: 'serve',
    configureServer(server) {
      // 처음 불러온 파일의 해시를 기록해 둔다
      server.middlewares.use(async (req, _res, next) => {
        next();
        const url = req.url?.split('?')[0];
        if (!url?.startsWith('/src/') && url !== '/index.html') return;
        const file = server.config.root.replace(/\\/g, '/') + decodeURIComponent(url);
        if (!hashes.has(file)) {
          const h = await hashOf(file);
          if (h) hashes.set(file, h);
        }
      });
    },
    async hotUpdate({ file }) {
      const normalized = file.replace(/\\/g, '/');
      const h = await hashOf(normalized);
      if (h == null) return;
      // 환경(client 등)마다 따로 비교해야 한쪽이 먼저 해시를 갱신해도 다른 쪽이 변경을 놓치지 않는다
      const key = `${this.environment.name}:${normalized}`;
      const prev = hashes.get(key) ?? hashes.get(normalized);
      hashes.set(key, h);
      if (prev === h) return []; // 내용이 같으면 무시
    },
  };
}

export default defineConfig({
  plugins: [ignoreUnchangedFiles()],
  server: {
    watch: {
      // 빌드 결과·로그·에디터 설정은 감시하지 않는다
      ignored: ['**/dist/**', '**/*.log', '**/.claude/**', '**/docs/**', '**/tests/**'],
    },
  },
});
