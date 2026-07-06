# 🚕 RL Taxi Route Optimization

An interactive **Reinforcement Learning** simulator built using **Python** and **Gymnasium's Taxi-v3 environment**. This project demonstrates how an intelligent taxi agent learns the optimal route to pick up and drop off passengers using **Q-Learning** and **SARSA** through trial and error. It features a modern dashboard with real-time training visualization, configurable hyperparameters, and performance analytics, making it ideal for beginners learning Reinforcement Learning concepts.

---

## 📌 Features

- 🚕 Interactive Taxi-v3 Simulation
- 🧠 Supports Q-Learning and SARSA
- 📊 Real-time Training Statistics
- ⚙️ Adjustable Hyperparameters
  - Learning Rate (α)
  - Discount Factor (γ)
  - Epsilon (ε)
  - Epsilon Decay
- 📈 Live Reward & Training Visualization
- 🎮 Manual Step and Auto Play Modes
- 📉 Q-Value Visualization
- 🌙 Modern Responsive Dashboard
- 🔄 Reset Environment & Q-Table

---

## 🛠️ Technologies Used

- Python
- Gymnasium
- NumPy
- Matplotlib
- Reinforcement Learning
- Q-Learning
- SARSA

---

## 📂 Project Structure

```
RL-Taxi-Route-Optimization/
│── app.py
│── train.py
│── q_learning.py
│── sarsa.py
│── utils.py
│── requirements.txt
│── README.md
```

---

## 🚀 Installation

### Clone the Repository

```bash
git clone https://github.com/your-username/RL-Taxi-Route-Optimization.git
```

### Navigate to the Project

```bash
cd RL-Taxi-Route-Optimization
```

### Install Dependencies

```bash
pip install -r requirements.txt
```

### Run the Project

```bash
python app.py
```

---

## 🎯 Reinforcement Learning Workflow

```
Environment
      │
      ▼
 Observe State
      │
      ▼
 Choose Action
      │
      ▼
 Receive Reward
      │
      ▼
 Update Q-Table
      │
      ▼
 Learn Better Policy
      │
      ▼
 Repeat
```

---

## 🧠 Algorithms

### Q-Learning
An off-policy Reinforcement Learning algorithm that updates the Q-table using the maximum future reward.

### SARSA
An on-policy Reinforcement Learning algorithm that updates the Q-table based on the action actually taken by the agent.

---

## 🎮 Environment

The project uses **Taxi-v3**, where the agent must:

- Navigate the grid
- Pick up the passenger
- Reach the destination
- Drop off the passenger
- Maximize cumulative rewards while minimizing penalties

---

## 📊 Reward System

| Action | Reward |
|---------|--------|
| Normal Move | -1 |
| Successful Drop-off | +20 |
| Wrong Pickup | -10 |
| Wrong Drop-off | -10 |

---

## 📸 Dashboard

The simulator includes:

- Live Taxi Position
- Passenger Status
- Destination Tracking
- Current State & Action
- Training Progress
- Episode Statistics
- Reward Analytics
- Q-Value Display
- Manual Controls

---

## 📚 Learning Outcomes

This project helps you understand:

- Reinforcement Learning fundamentals
- Agent–Environment interaction
- States, Actions, and Rewards
- Exploration vs Exploitation
- Q-Table updates
- Policy Learning
- Hyperparameter tuning
- Performance evaluation

---

## 🎯 Future Improvements

- ✅ Deep Q Network (DQN)
- ✅ PPO Algorithm
- ✅ Custom Grid Environment
- ✅ Heatmap Visualization
- ✅ Training Graphs
- ✅ Model Saving & Loading
- ✅ Multi-Agent Support

---

## 🤝 Contributing

Contributions, suggestions, and improvements are always welcome. Feel free to fork the repository, open issues, or submit pull requests.

---

## ⭐ Support

If you found this project helpful, please consider giving it a **⭐ Star** on GitHub.

---

## 📄 License

This project is licensed under the **MIT License**.

---

**Made with ❤️ to simplify Reinforcement Learning for beginners.**
