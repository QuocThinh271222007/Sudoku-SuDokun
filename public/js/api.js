export async function fetchValidate(grid) {
  const res = await fetch('/api/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grid }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Kiểm tra thất bại');
  return data;
}

export async function fetchSolve(grid) {
  const res = await fetch('/api/solve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grid }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Yêu cầu giải thất bại');
  return data;
}

export async function fetchSolveStream(grid, signal, onMessage) {
  const res = await fetch('/api/solve/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grid }),
    signal,
  });
  if (!res.ok || !res.body) throw new Error('Không thể khởi tạo luồng SSE');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let currentEventName = 'message';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      if (line.startsWith('event:')) {
        currentEventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        const payload = JSON.parse(line.slice(5).trim());
        onMessage(currentEventName, payload);
      }
    }
  }
}
