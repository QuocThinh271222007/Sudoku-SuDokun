export async function fetchGenerate(difficulty = 'easy') {
  const res = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ difficulty }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Tạo ván mới thất bại');
  return data;
}

export async function fetchCheckSolvable(grid) {
  const res = await fetch('/api/check-solvable', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grid }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Kiểm tra khả năng giải thất bại');
  return data;
}

export async function fetchHints(grid, count = 3) {
  const res = await fetch('/api/hint', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grid, count }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Lấy gợi ý thất bại');
  return data;
}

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
