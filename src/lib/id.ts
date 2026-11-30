// crypto.randomUUID 는 https 에서만 동작하므로(사내망 http 테스트 대비) 직접 만든다
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9)
