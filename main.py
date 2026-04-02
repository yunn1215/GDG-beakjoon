from fastapi import FastAPI, HTTPException, Body
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import json
import subprocess
import os
import tempfile
import time

app = FastAPI()

# 데이터 로드
PROBLEMS_FILE = 'data/problems.json'
with open(PROBLEMS_FILE, 'r', encoding='utf-8') as f:
    problems = json.load(f)

# 폴더 생성
SOLUTIONS_DIR = 'solutions'
os.makedirs(SOLUTIONS_DIR, exist_ok=True)

class Submission(BaseModel):
    problem_id: int
    code: str

@app.get("/api/problems")
def get_problems():
    solved_ids = []
    if os.path.exists(SOLUTIONS_DIR):
        files = os.listdir(SOLUTIONS_DIR)
        # 파일명에서 ID 추출 (예: "1_Bronze_A+B.py" -> "1")
        for f in files:
            if f.endswith(".py"):
                try:
                    problem_id = int(f.split('_')[0])
                    solved_ids.append(problem_id)
                except:
                    continue
                    
    return [
        {
            "id": p["id"], 
            "level": p["level"], 
            "title": p["title"],
            "solved": p["id"] in solved_ids
        } for p in problems
    ]

@app.get("/api/problems/{problem_id}")
def get_problem(problem_id: int):
    for p in problems:
        if p["id"] == problem_id:
            return p
    raise HTTPException(status_code=404, detail="Problem not found")

@app.post("/api/submit")
def submit_code(submission: Submission):
    problem = next((p for p in problems if p["id"] == submission.problem_id), None)
    if not problem:
        raise HTTPException(status_code=404, detail="Problem not found")

    test_cases = problem.get("test_cases", [])
    all_passed = True
    results = []

    for idx, tc in enumerate(test_cases):
        input_data = tc["input"]
        expected_output = tc["expected"].strip()

        with tempfile.NamedTemporaryFile(suffix=".py", delete=False) as tmp:
            tmp.write(submission.code.encode('utf-8'))
            tmp_path = tmp.name

        try:
            start_time = time.time()
            process = subprocess.run(
                ["python3", tmp_path],
                input=input_data,
                text=True,
                capture_output=True,
                timeout=2 # 2초 제한
            )
            elapsed_time = time.time() - start_time
            
            actual_output = process.stdout.strip()
            
            if process.returncode != 0:
                results.append({"status": "Runtime Error", "detail": process.stderr})
                all_passed = False
                break
            
            if actual_output == expected_output:
                results.append({"status": "Correct", "time": f"{elapsed_time:.3f}s"})
            else:
                results.append({"status": "Wrong Answer", "actual": actual_output, "expected": expected_output})
                all_passed = False
                break
                
        except subprocess.TimeoutExpired:
            results.append({"status": "Time Limit Exceeded"})
            all_passed = False
            break
        except Exception as e:
            results.append({"status": "Error", "detail": str(e)})
            all_passed = False
            break
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)

    if all_passed:
        # 정답일 경우 로컬에 저장
        filename = f"{problem['id']}_{problem['title'].replace(' ', '_')}.py"
        filepath = os.path.join(SOLUTIONS_DIR, filename)
        with open(filepath, "w", encoding='utf-8') as f:
            f.write(submission.code)
        return {"status": "Correct", "results": results, "saved_to": filepath}
    
    return {"status": "Incorrect", "results": results}

# 정적 파일 서빙 (프론트엔드)
app.mount("/", StaticFiles(directory="static", html=True), name="static")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
