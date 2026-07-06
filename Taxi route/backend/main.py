import asyncio
import os
import time
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
import numpy as np

from backend.env import TaxiEnv
from backend.agent import RLAgent

app = FastAPI(title="Taxi Route Optimization RL Sandbox")

# CORS middleware for dev
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global instances
env = TaxiEnv()
agent = RLAgent(env)

class StepRequest(BaseModel):
    action: int

@app.get("/api/env/info")
def get_env_info():
    """Returns static grid settings and location definitions."""
    return {
        "grid_size": env.grid_size,
        "locs": env.locs,
        "loc_names": env.loc_names,
        "actions": {
            0: "South",
            1: "North",
            2: "East",
            3: "West",
            4: "Pickup",
            5: "Dropoff"
        }
    }

@app.post("/api/env/reset")
def reset_env():
    """Resets the environment state."""
    state = env.reset()
    return {
        "state": state,
        "taxi_row": env.taxi_row,
        "taxi_col": env.taxi_col,
        "passenger_in_taxi": env.passenger_in_taxi,
        "passenger_row": env.passenger_row,
        "passenger_col": env.passenger_col,
        "grid": env.get_grid_representation(),
        "done": env.done
    }

@app.post("/api/env/step")
def step_env(req: StepRequest):
    """Executes a single step in the environment."""
    if req.action < 0 or req.action > 5:
        raise HTTPException(status_code=400, detail="Invalid action. Must be 0-5.")
    
    state, reward, done, info = env.step(req.action)
    return {
        "state": state,
        "taxi_row": env.taxi_row,
        "taxi_col": env.taxi_col,
        "passenger_in_taxi": env.passenger_in_taxi,
        "passenger_row": env.passenger_row,
        "passenger_col": env.passenger_col,
        "reward": reward,
        "done": done,
        "wall_collision": info.get("wall_collision", False),
        "invalid_action": info.get("invalid_action", False),
        "grid": env.get_grid_representation()
    }

@app.post("/api/agent/reset-q")
def reset_agent():
    """Resets the Q-table."""
    agent.reset_q_table()
    return {"message": "Q-table reset successfully."}

@app.get("/api/agent/qtable")
def get_qtable():
    """Retrieves the raw Q-table list representation."""
    return {"q_table": agent.export_q_table()}

@app.post("/api/agent/evaluate")
def evaluate_agent():
    """Runs evaluation episodes and returns step-by-step traces."""
    traces = agent.evaluate(num_episodes=5)
    return {"episodes": traces}

# WebSockets for live interactive training
@app.websocket("/ws/train")
async def websocket_train(websocket: WebSocket):
    await websocket.accept()
    
    try:
        # First, receive the training parameters from client (or empty dict)
        data = await websocket.receive_json()
        num_episodes = data.get("num_episodes", 300)
        alpha = data.get("alpha", 0.2)
        gamma = data.get("gamma", 0.95)
        epsilon_start = data.get("epsilon_start", 0.1)
        epsilon_decay = data.get("epsilon_decay", 0.0)
        min_epsilon = data.get("min_epsilon", 0.1)
        
        print(f"WS: Starting training: {num_episodes} episodes")
        
        # State dictionary for interactive controls
        control_state = {"paused": False, "stopped": False}
        
        async def socket_listener():
            try:
                while True:
                    msg = await websocket.receive_json()
                    cmd = msg.get("command")
                    if cmd == "pause":
                        control_state["paused"] = True
                        print("WS Command: PAUSE")
                    elif cmd == "resume":
                        control_state["paused"] = False
                        print("WS Command: RESUME")
                    elif cmd == "stop":
                        control_state["stopped"] = True
                        print("WS Command: STOP")
                        break
            except WebSocketDisconnect:
                control_state["stopped"] = True
            except Exception as e:
                print(f"WS Listener error: {e}")
                control_state["stopped"] = True

        # Start listener task
        listener_task = asyncio.create_task(socket_listener())
        
        # Run training loop generator
        trainer = agent.train_generator(
            num_episodes=num_episodes,
            alpha=alpha,
            gamma=gamma,
            epsilon_start=epsilon_start,
            epsilon_decay=epsilon_decay,
            min_epsilon=min_epsilon,
            algorithm="q-learning",
            max_steps=200
        )
        
        rewards_history = []
        start_time = time.time()
        
        # Stream results
        for stats in trainer:
            # Handle stopped command
            if control_state["stopped"]:
                break
                
            # Handle paused command
            while control_state["paused"]:
                if control_state["stopped"]:
                    break
                await asyncio.sleep(0.1)
                
            if control_state["stopped"]:
                break
                
            # Compute stats
            rewards_history.append(stats["reward"])
            if len(rewards_history) > 100:
                rewards_history.pop(0)
            
            elapsed = time.time() - start_time
            stats["elapsed"] = round(elapsed, 1)
            stats["speed"] = round(stats["episode"] / elapsed) if elapsed > 0 else 0
            stats["avg_reward"] = float(np.mean(rewards_history))
            
            # Send progress report
            await websocket.send_json({
                "type": "progress",
                "data": stats
            })
            
            # Visual throttling (since 300 episodes is very fast, we give a tiny yield to let listener run)
            await asyncio.sleep(0.002)

        # Cancel listener task safely
        listener_task.cancel()
        
        # Send completion signal
        await websocket.send_json({
            "type": "complete",
            "message": "Training finished successfully!",
            "q_table_preview": agent.export_q_table()[:1][:1]
        })
        
    except WebSocketDisconnect:
        print("WS: Client disconnected during training.")
    except Exception as e:
        print(f"WS Error: {str(e)}")
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
        except:
            pass

# Serve static files for frontend SPA
frontend_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend")
if os.path.exists(frontend_dir):
    app.mount("/static", StaticFiles(directory=frontend_dir), name="static")

    @app.get("/")
    def read_root():
        """Serves index.html by default."""
        return FileResponse(os.path.join(frontend_dir, "index.html"))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
