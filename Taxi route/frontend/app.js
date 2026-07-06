// Global Application State
let envInfo = null;
let currentEnvState = null;
let qTable = null;
let trainingChart = null;
let socket = null;
let isTraining = false;
let isPlaying = false;
let playInterval = null;

// DOM Elements
const gridBoard = document.getElementById("grid-board");
const btnResetEnv = document.getElementById("btn-reset-env");
const btnAuto = document.getElementById("btn-auto");
const btnTrain = document.getElementById("btn-train");
const btnResetQ = document.getElementById("btn-reset-q");
const togglePolicy = document.getElementById("toggle-policy");
const trainStatusBadge = document.getElementById("train-status-badge");
const progressContainer = document.getElementById("training-progress-container");
const progressBar = document.getElementById("training-progress-bar");
const liveStatsDiv = document.getElementById("live-training-stats");

// Stats Displays
const txtTaxiPos = document.getElementById("taxi-pos");
const txtPassStatus = document.getElementById("pass-status");
const txtDestPos = document.getElementById("dest-pos");
const txtStepReward = document.getElementById("step-reward");
const txtStepCount = document.getElementById("step-count");
const txtCumulativeReward = document.getElementById("cumulative-reward");

// Run Stats Header
const hEpisode = document.getElementById("grid-header-episode");
const hState = document.getElementById("grid-header-state");
const hAction = document.getElementById("grid-header-action");
const hReward = document.getElementById("grid-header-reward");

// WebSocket training stats
const txtTrainSpeed = document.getElementById("train-speed");
const txtTrainElapsed = document.getElementById("train-elapsed");
const txtTrainAvgReward = document.getElementById("train-avg-reward");

// Actions names mapping
const ACTIONS = ["South", "North", "East", "West", "Pickup", "Dropoff"];

// Initialize
window.addEventListener("DOMContentLoaded", async () => {
    initChart();
    setupControls();
    setupKeyboardControls();
    await fetchEnvInfo();
    await resetEnvironment();
    await fetchQTable();
});

function setupControls() {
    btnResetEnv.addEventListener("click", resetEnvironment);
    btnAuto.addEventListener("click", toggleAutoPlay);
    btnTrain.addEventListener("click", toggleTraining);
    btnResetQ.addEventListener("click", resetQTable);
    togglePolicy.addEventListener("change", () => renderGrid(currentEnvState.grid));

    // Manual drive buttons
    document.querySelectorAll(".drive-btn").forEach(button => {
        button.addEventListener("click", () => {
            const action = parseInt(button.getAttribute("data-action"));
            performStep(action);
        });
    });
}

function setupKeyboardControls() {
    window.addEventListener("keydown", (e) => {
        if (isTraining || isPlaying) return;
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) {
            e.preventDefault(); // prevent window scrolling
        }

        switch (e.key) {
            case "ArrowUp":
            case "w":
            case "W":
                performStep(1); // North
                break;
            case "ArrowDown":
            case "s":
            case "S":
                performStep(0); // South
                break;
            case "ArrowRight":
            case "d":
            case "D":
                performStep(2); // East
                break;
            case "ArrowLeft":
            case "a":
            case "A":
                performStep(3); // West
                break;
            case "p":
            case "P":
            case " Space":
                performStep(4); // Pickup
                break;
            case "o":
            case "O":
            case "Enter":
                performStep(5); // Dropoff
                break;
        }
    });
}

// Fetch general environment info
async function fetchEnvInfo() {
    try {
        const response = await fetch("/api/env/info");
        envInfo = await response.json();
    } catch (e) {
        console.error("Failed to load environment layouts", e);
    }
}

// Reset Environment state
async function resetEnvironment() {
    stopAutoPlay();
    try {
        const response = await fetch("/api/env/reset", { method: "POST" });
        currentEnvState = await response.json();
        
        // Reset statistics safely without dummy representations
        txtStepReward.textContent = "Waiting...";
        txtStepCount.textContent = "0";
        txtCumulativeReward.textContent = "0";
        txtCumulativeReward.className = "text-sm font-bold text-brand-text";
        
        hEpisode.textContent = "-";
        hState.textContent = "Reset Done";
        hAction.textContent = "-";
        hReward.textContent = "-";

        updateStatsDisplay(currentEnvState);
        renderGrid(currentEnvState.grid);
    } catch (error) {
        console.error("Error resetting env:", error);
    }
}

// Perform action step
async function performStep(action) {
    try {
        const response = await fetch("/api/env/step", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: action })
        });
        const result = await response.json();
        
        // Visual reward popups
        spawnRewardPopup(result.reward);

        currentEnvState = result;
        
        // Update stats
        txtStepReward.textContent = result.reward;
        txtStepCount.textContent = parseInt(txtStepCount.textContent) + 1;
        
        const currentCumReward = parseInt(txtCumulativeReward.textContent) + result.reward;
        txtCumulativeReward.textContent = currentCumReward;
        if (currentCumReward >= 0) {
            txtCumulativeReward.className = "text-sm font-bold text-brand-green";
        } else {
            txtCumulativeReward.className = "text-sm font-bold text-brand-red";
        }

        // Header monitors
        hState.textContent = `(${result.state[0]}, ${result.state[1]}, ${result.state[2]}, ${result.state[3]})`;
        hAction.textContent = ACTIONS[action] || "None";
        hReward.textContent = result.reward;

        // Collision indicators
        if (result.wall_collision) {
            flashGridBorder("var(--brand-red)");
        }

        updateStatsDisplay(result);
        renderGrid(result.grid);

        if (result.done) {
            stopAutoPlay();
            setTimeout(() => {
                alert(`🏁 Destination reached successfully!\nTotal steps taken: ${txtStepCount.textContent}\nCumulative Score: ${txtCumulativeReward.textContent}`);
                resetEnvironment();
            }, 150);
        }
    } catch (error) {
        console.error("Action step failure:", error);
    }
}

// Floats the step reward values directly over the active taxi icon
function spawnRewardPopup(reward) {
    const taxiEl = document.querySelector(".taxi-agent");
    if (!taxiEl) return;
    
    const parentCell = taxiEl.parentElement;
    if (parentCell) {
        const popup = document.createElement("div");
        popup.className = "floating-reward select-none";
        
        if (reward > 0) {
            popup.textContent = `+${reward}`;
            popup.style.color = "var(--brand-green)";
        } else {
            popup.textContent = `${reward}`;
            popup.style.color = "var(--brand-red)";
        }
        
        parentCell.appendChild(popup);
        
        // Autoremove after float animation finishes
        setTimeout(() => {
            popup.remove();
        }, 1100);
    }
}

function flashGridBorder(color) {
    gridBoard.style.borderColor = color;
    gridBoard.style.boxShadow = `0 0 35px ${color}`;
    setTimeout(() => {
        gridBoard.style.borderColor = "#1e293b";
        gridBoard.style.boxShadow = "0 10px 30px rgba(0, 0, 0, 0.6), 0 0 30px rgba(139, 92, 246, 0.15), inset 0 4px 10px rgba(0, 0, 0, 0.8)";
    }, 250);
}

// Renders grid cell-by-cell
function renderGrid(gridData) {
    gridBoard.innerHTML = "";
    if (!gridData) return;
    
    for (let r = 0; r < gridData.length; r++) {
        for (let c = 0; c < gridData[r].length; c++) {
            const cell = gridData[r][c];
            const cellDiv = document.createElement("div");
            cellDiv.className = "grid-cell text-brand-muted hover:text-brand-text cursor-crosshair rounded-md";
            
            // Render physical grid walls
            if (isCellWallRight(r, c)) {
                cellDiv.classList.add("wall-right");
            }
            
            // Station labels (R, G, Y, B)
            if (cell.label) {
                const label = document.createElement("span");
                label.className = "station-label select-none";
                label.textContent = cell.label;
                cellDiv.appendChild(label);
            }
            
            // Taxi Icon
            if (cell.is_taxi) {
                const taxi = document.createElement("span");
                taxi.className = "taxi-agent select-none";
                taxi.textContent = cell.passenger_in_taxi ? "🚕" : "🚖";
                if (cell.passenger_in_taxi) {
                    taxi.classList.add("has-pass");
                }
                cellDiv.appendChild(taxi);
            }
            
            // Passenger Icon
            if (cell.has_passenger) {
                const pass = document.createElement("span");
                pass.className = "passenger-wait select-none";
                pass.textContent = "🧍";
                cellDiv.appendChild(pass);
            }
            
            // Destination flag
            if (cell.is_destination) {
                const dest = document.createElement("span");
                dest.className = "dest-flag select-none";
                dest.textContent = "🏁";
                cellDiv.appendChild(dest);
            }
            
            // Policy Direction overlay (when toggle active and training completed)
            if (togglePolicy.checked && qTable && !isTraining && !cell.is_taxi) {
                const bestAction = getBestActionForCell(r, c);
                if (bestAction !== null) {
                    const arrow = document.createElement("span");
                    arrow.className = "policy-arrow select-none";
                    arrow.textContent = getArrowIcon(bestAction);
                    cellDiv.appendChild(arrow);
                }
            }
            gridBoard.appendChild(cellDiv);
        }
    }
}

// Maps walls layout in CSS
function isCellWallRight(row, col) {
    if (row === 0 || row === 1) {
        return col === 1;
    }
    if (row === 3 || row === 4) {
        return col === 0 || col === 2;
    }
    return false;
}

// Sanitized stats displays (avoiding undefined/null)
function updateStatsDisplay(state) {
    if (!state) return;
    
    txtTaxiPos.textContent = `(${state.taxi_row}, ${state.taxi_col})`;
    
    if (state.passenger_in_taxi) {
        txtPassStatus.textContent = "🟢 In Taxi";
        txtPassStatus.className = "text-sm font-bold text-brand-green";
    } else {
        const index = state.passenger_loc_idx;
        const name = (envInfo && envInfo.loc_names[index]) ? envInfo.loc_names[index] : "Waiting...";
        txtPassStatus.textContent = `🟡 Awaiting Pickup (${name})`;
        txtPassStatus.className = "text-sm font-bold text-brand-orange";
    }
    
    if (state.done) {
        txtPassStatus.textContent = "🏁 Delivered";
        txtPassStatus.className = "text-sm font-bold text-brand-green";
    }
    
    const dIndex = state.destination_loc_idx;
    const destName = (envInfo && envInfo.loc_names[dIndex]) ? envInfo.loc_names[dIndex] : "Destination Pending";
    txtDestPos.textContent = destName;
}

// Fetch current Q-table
async function fetchQTable() {
    try {
        const response = await fetch("/api/agent/qtable");
        const data = await response.json();
        qTable = data.q_table;
        renderGrid(currentEnvState.grid);
        btnAuto.disabled = false; // enable auto-play since table exists
    } catch (e) {
        console.error("Q-table fetching failed", e);
    }
}

// Retrieves optimal action index
function getBestActionForCell(row, col) {
    if (!qTable || !currentEnvState) return null;
    
    const pIdx = currentEnvState.passenger_loc_idx;
    const dIdx = currentEnvState.destination_loc_idx;
    const pStatus = currentEnvState.passenger_in_taxi ? 1 : 0;
    
    const values = qTable[row][col][pIdx][dIdx][pStatus];
    if (values.every(v => v === 0)) return null;
    
    let bestAct = 0;
    let maxVal = values[0];
    for (let a = 1; a < values.length; a++) {
        if (values[a] > maxVal) {
            maxVal = values[a];
            bestAct = a;
        }
    }
    return bestAct;
}

function getArrowIcon(action) {
    return ["▼", "▲", "▶", "◀", "📦", "🏁"][action];
}

// Performs manual greedy action from Q-table
function stepManualAction() {
    if (!currentEnvState) return;
    const bestAction = getBestActionForCell(currentEnvState.taxi_row, currentEnvState.taxi_col);
    if (bestAction !== null) {
        performStep(bestAction);
    } else {
        performStep(Math.floor(Math.random() * 4)); // default random walk
    }
}

// Auto Play simulation controls
function toggleAutoPlay() {
    if (isPlaying) {
        stopAutoPlay();
    } else {
        startAutoPlay();
    }
}

function startAutoPlay() {
    isPlaying = true;
    btnAuto.innerHTML = `<i data-lucide="pause-circle" class="h-4 w-4"></i> Stop Auto Play`;
    btnAuto.className = "btn success shadow-glow-green";
    lucide.createIcons();
    
    playInterval = setInterval(() => {
        const bestAction = getBestActionForCell(currentEnvState.taxi_row, currentEnvState.taxi_col);
        if (bestAction !== null) {
            performStep(bestAction);
        } else {
            performStep(Math.floor(Math.random() * 4));
        }
    }, 450);
}

function stopAutoPlay() {
    isPlaying = false;
    btnAuto.innerHTML = `<i data-lucide="play" class="h-4 w-4"></i> Auto Play (Agent)`;
    btnAuto.className = "btn success";
    lucide.createIcons();
    if (playInterval) {
        clearInterval(playInterval);
        playInterval = null;
    }
}

// Resets agent memory
async function resetQTable() {
    if (!confirm("Confirm reset? This wipes the Q-Table database memory.")) return;
    try {
        await fetch("/api/agent/reset-q", { method: "POST" });
        
        // Reset chart arrays
        trainingChart.data.labels = [];
        trainingChart.data.datasets[0].data = [];
        trainingChart.update();
        
        await fetchQTable();
        btnAuto.disabled = true; // disable auto-play as Q-table is now cleared
    } catch (e) {
        console.error("Failed to reset Q-table", e);
    }
}

// WebSocket training handles
function toggleTraining() {
    if (isTraining) {
        stopTraining();
    } else {
        startTraining();
    }
}

function startTraining() {
    isTraining = true;
    btnTrain.innerHTML = `<i data-lucide="loader" class="h-4 w-4 animate-spin"></i> Stop Training`;
    btnTrain.className = "col-span-2 btn primary text-sm flex items-center justify-center gap-1.5 rounded-xl font-bold py-3 bg-brand-red hover:bg-red-600 shadow-lg";
    btnResetQ.disabled = true;
    btnAuto.disabled = true;
    
    // Clear graphs for clean data charting
    trainingChart.data.labels = [];
    trainingChart.data.datasets[0].data = [];
    trainingChart.update();

    // Toggle widgets views
    progressContainer.classList.remove("hidden");
    progressBar.style.width = "0%";
    liveStatsDiv.classList.remove("hidden");

    // Start training statistics
    trainStatusBadge.className = "inline-flex items-center gap-2 px-3 py-1 text-xs font-semibold rounded-full bg-brand-purple/20 border border-brand-purple/40 text-brand-purple";
    trainStatusBadge.innerHTML = `<span class="h-2 w-2 rounded-full bg-brand-purple animate-ping"></span> Training...`;
    lucide.createIcons();

    // WS Params
    const totalEps = 300; // hardcoded optimized eps
    const params = {
        num_episodes: totalEps,
        alpha: 0.2,
        gamma: 0.95,
        epsilon_start: 0.1,
        epsilon_decay: 0.0,
        min_epsilon: 0.1
    };

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    socket = new WebSocket(`${protocol}//${host}/ws/train`);

    socket.onopen = () => {
        socket.send(JSON.stringify(params));
    };

    socket.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === "progress") {
            const data = msg.data;
            
            // Append line values
            trainingChart.data.labels.push(data.episode);
            trainingChart.data.datasets[0].data.push(data.reward);
            
            // Throttle chart rendering to preserve browser main thread speed
            const isFinished = (data.episode === totalEps);
            const isFrequentUpdate = (data.episode <= 100) || (data.episode % 10 === 0);
            if (isFrequentUpdate || isFinished) {
                trainingChart.update("none");
            }
            
            // Update Progress bar
            const percent = ((data.episode / totalEps) * 100).toFixed(0);
            progressBar.style.width = `${percent}%`;
            
            // Update stats grid
            txtTrainSpeed.textContent = `${data.speed} eps/s`;
            txtTrainElapsed.textContent = `${data.elapsed}s`;
            txtTrainAvgReward.textContent = data.avg_reward.toFixed(1);
            
            // Header stats
            hEpisode.textContent = `${data.episode}/${totalEps}`;
            hReward.textContent = data.reward;
        } else if (msg.type === "complete") {
            cleanupTraining(msg.message);
        } else if (msg.type === "error") {
            cleanupTraining("Training Error: " + msg.message);
        }
    };

    socket.onclose = () => {
        cleanupTraining("Training connection closed.");
    };
}

function stopTraining() {
    if (socket && isTraining) {
        socket.send(JSON.stringify({ command: "stop" }));
    }
}

function cleanupTraining(alertMsg) {
    if (!isTraining) return;
    
    isTraining = false;
    
    btnTrain.innerHTML = `<i data-lucide="zap" class="h-4 w-4"></i> Start Auto-Training`;
    btnTrain.className = "col-span-2 btn primary text-sm flex items-center justify-center gap-1.5 rounded-xl font-bold py-3";
    
    btnResetQ.disabled = false;
    btnAuto.disabled = false;
    
    progressContainer.classList.add("hidden");
    progressBar.style.width = "0%";
    liveStatsDiv.classList.add("hidden");
    
    trainStatusBadge.className = "inline-flex items-center gap-2 px-3 py-1 text-xs font-semibold rounded-full bg-slate-800 border border-brand-border text-brand-muted";
    trainStatusBadge.innerHTML = `<span class="h-2 w-2 rounded-full bg-brand-muted animate-ping"></span> Idle`;
    
    lucide.createIcons();
    
    if (socket) {
        socket.close();
        socket = null;
    }
    
    alert(alertMsg);
    fetchQTable(); // Retrieve new model values
    resetEnvironment();
}

// Chart.js config
function initChart() {
    const ctx = document.getElementById('training-chart').getContext('2d');
    trainingChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Episode Reward Score',
                    data: [],
                    borderColor: '#22c55e',
                    backgroundColor: 'rgba(34, 197, 94, 0.05)',
                    borderWidth: 2,
                    pointRadius: 0,
                    tension: 0.2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            scales: {
                x: {
                    title: {
                        display: true,
                        text: 'Episode',
                        color: '#9ca3af',
                        font: { family: 'Outfit', size: 10 }
                    },
                    grid: { color: 'rgba(255, 255, 255, 0.03)' },
                    ticks: { color: '#9ca3af', font: { family: 'Inter', size: 9 } }
                },
                y: {
                    title: {
                        display: true,
                        text: 'Total Reward Score',
                        color: '#22c55e',
                        font: { family: 'Outfit', size: 10 }
                    },
                    grid: { color: 'rgba(255, 255, 255, 0.03)' },
                    ticks: { color: '#9ca3af', font: { family: 'Inter', size: 9 } }
                }
            },
            plugins: {
                legend: {
                    display: false // hide legend to keep clean
                }
            }
        }
    });
}
