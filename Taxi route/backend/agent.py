import numpy as np
import json
import os
from backend.env import TaxiEnv

class RLAgent:
    def __init__(self, env: TaxiEnv):
        self.env = env
        
        # Dimensions of state space components
        self.num_taxi_rows = env.max_row
        self.num_taxi_cols = env.max_col
        self.num_passenger_locs = len(env.locs)
        self.num_destination_locs = len(env.locs)
        self.num_passenger_status = 2  # 0: at pickup, 1: in taxi
        self.num_actions = 6
        
        self.reset_q_table()

    def reset_q_table(self):
        """Initializes the Q-table to zeros."""
        self.q_table = np.zeros((
            self.num_taxi_rows,
            self.num_taxi_cols,
            self.num_passenger_locs,
            self.num_destination_locs,
            self.num_passenger_status,
            self.num_actions
        ))

    def select_action(self, state, epsilon=0.1):
        """Epsilon-greedy action selection."""
        if np.random.uniform(0, 1) < epsilon:
            return np.random.randint(0, self.num_actions)  # Explore
        else:
            return int(np.argmax(self.q_table[state]))      # Exploit

    def update_q_learning(self, state, action, reward, next_state, alpha=0.2, gamma=0.95):
        """Q-learning Q-value update rule."""
        old_q = self.q_table[state][action]
        next_max_q = np.max(self.q_table[next_state])
        self.q_table[state][action] = old_q + alpha * (reward + gamma * next_max_q - old_q)

    def train_generator(self, num_episodes=300, alpha=0.2, gamma=0.95, 
                        epsilon_start=0.1, epsilon_decay=0.0, min_epsilon=0.1, 
                        algorithm="q-learning", max_steps=200):
        """
        Trains the agent and yields progress metrics per episode for streaming.
        Designed for instant training with dense rewards.
        """
        epsilon = epsilon_start
        
        for episode in range(num_episodes):
            state = self.env.reset()
            done = False
            total_reward = 0
            steps = 0
            
            while not done and steps < max_steps:
                action = self.select_action(state, epsilon)
                next_state, reward, done, _ = self.env.step(action)
                self.update_q_learning(state, action, reward, next_state, alpha, gamma)
                    
                state = next_state
                total_reward += reward
                steps += 1
                
            # Decay epsilon (or keep constant since dense rewards guide convergence)
            if epsilon_decay > 0:
                epsilon = max(min_epsilon, epsilon - epsilon_decay)
            
            yield {
                "episode": episode + 1,
                "reward": int(total_reward),
                "steps": int(steps),
                "epsilon": float(epsilon)
            }

    def evaluate(self, num_episodes=5, max_steps=100):
        """
        Runs evaluation episodes using the greedy policy (no exploration)
        and returns the full trace of steps for frontend replay.
        """
        episode_traces = []
        
        for ep in range(num_episodes):
            state = self.env.reset()
            done = False
            steps = 0
            total_reward = 0
            trace = []
            
            # Log starting state
            trace.append({
                "step": steps,
                "taxi_row": self.env.taxi_row,
                "taxi_col": self.env.taxi_col,
                "passenger_in_taxi": self.env.passenger_in_taxi,
                "passenger_row": self.env.passenger_row,
                "passenger_col": self.env.passenger_col,
                "action": -1,
                "reward": 0,
                "grid": self.env.get_grid_representation()
            })
            
            while not done and steps < max_steps:
                # Select greedy action (exploit only)
                action = int(np.argmax(self.q_table[state]))
                next_state, reward, done, info = self.env.step(action)
                
                steps += 1
                total_reward += reward
                state = next_state
                
                trace.append({
                    "step": steps,
                    "taxi_row": self.env.taxi_row,
                    "taxi_col": self.env.taxi_col,
                    "passenger_in_taxi": self.env.passenger_in_taxi,
                    "passenger_row": self.env.passenger_row,
                    "passenger_col": self.env.passenger_col,
                    "action": action,
                    "reward": reward,
                    "wall_collision": info.get("wall_collision", False),
                    "grid": self.env.get_grid_representation()
                })
                
            episode_traces.append({
                "episode_index": ep + 1,
                "total_reward": total_reward,
                "steps": steps,
                "success": done,
                "trace": trace
            })
            
        return episode_traces

    def export_q_table(self):
        """Converts the Q-table to a nested list for JSON serialization."""
        return self.q_table.tolist()

    def import_q_table(self, q_table_list):
        """Loads a Q-table from a nested list."""
        self.q_table = np.array(q_table_list)
