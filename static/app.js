let editor;
let currentProblemId = null;

// Monaco Editor 초기화
require.config({ paths: { 'vs': 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.44.0/min/vs' } });
require(['vs/editor/editor.main'], function () {
    editor = monaco.editor.create(document.getElementById('editor-container'), {
        value: '# 여기에 코드를 입력하세요\n# 예: print("Hello World")',
        language: 'python',
        theme: 'vs-dark',
        automaticLayout: true
    });
});

// Split.js 초기화
Split(['#left-panel', '#right-panel'], {
    sizes: [40, 60],
    minSize: 300,
    gutterSize: 5,
});

// 문제 목록 로드
async function loadProblems() {
    const currentVal = document.getElementById('problem-select').value;
    const response = await fetch('/api/problems');
    const problems = await response.json();
    const select = document.getElementById('problem-select');
    
    // 기존 옵션 제거 (첫 번째 제외)
    while (select.options.length > 1) {
        select.remove(1);
    }
    
    problems.forEach(p => {
        const option = document.createElement('option');
        option.value = p.id;
        const status = p.solved ? '✅ ' : '';
        option.textContent = `${status}[${p.level}] ${p.title}`;
        if (p.solved) option.style.color = '#4caf50';
        select.appendChild(option);
    });

    // 선택 상태 유지
    if (currentVal) select.value = currentVal;
}

// 문제 상세 로드
async function loadProblemDetail(id) {
    if (!id) return;
    const response = await fetch(`/api/problems/${id}`);
    const p = await response.json();
    
    document.getElementById('problem-title').textContent = p.title;
    document.getElementById('problem-level').textContent = p.level;
    document.getElementById('problem-level').className = `difficulty ${p.level}`;
    document.getElementById('problem-desc').textContent = p.description;
    document.getElementById('input-desc').textContent = p.input_desc;
    document.getElementById('output-desc').textContent = p.output_desc;
    
    currentProblemId = id;

    // 에디터 내용 초기화
    if (editor) {
        editor.setValue('# 여기에 코드를 입력하세요\n# 예: print("Hello World")');
    }

    // 결과창 초기화
    document.getElementById('status-display').textContent = '대기 중...';
    document.getElementById('status-display').style.color = 'white';
    document.getElementById('output-display').textContent = '';
}

// 코드 제출
async function submitCode() {
    if (!currentProblemId) {
        alert('문제를 먼저 선택해주세요!');
        return;
    }

    const code = editor.getValue();
    const statusDisplay = document.getElementById('status-display');
    const outputDisplay = document.getElementById('output-display');

    statusDisplay.textContent = '제출 중...';
    statusDisplay.style.color = 'white';
    outputDisplay.textContent = '';

    try {
        const response = await fetch('/api/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ problem_id: parseInt(currentProblemId), code: code })
        });
        
        const result = await response.json();
        
        if (result.status === 'Correct') {
            statusDisplay.textContent = '정답입니다! 🎉';
            statusDisplay.style.color = '#4caf50';
            outputDisplay.textContent = `저장 위치: ${result.saved_to}\n실행 시간: ${result.results[0].time}`;
            
            // 문제 목록 새로고침 (체크 표시 업데이트)
            loadProblems();
        } else {
            const errorRes = result.results[0];
            statusDisplay.textContent = `${errorRes.status} ❌`;
            statusDisplay.style.color = '#f44336';
            
            if (errorRes.status === 'Wrong Answer') {
                outputDisplay.textContent = `예상 출력:\n${errorRes.expected}\n\n실제 출력:\n${errorRes.actual}`;
            } else {
                outputDisplay.textContent = errorRes.detail || '런타임 에러 또는 시간 초과';
            }
        }
    } catch (error) {
        statusDisplay.textContent = '서버 오류';
        outputDisplay.textContent = error.message;
    }
}

// 이벤트 리스너
document.getElementById('problem-select').addEventListener('change', (e) => {
    loadProblemDetail(e.target.value);
});

document.getElementById('submit-btn').addEventListener('click', submitCode);

// 초기 로드
loadProblems();
