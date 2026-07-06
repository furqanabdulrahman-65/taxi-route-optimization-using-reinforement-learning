import numpy as np
import random

class TaxiEnv:
    def __init__(self, grid_size=(5, 5)):
        self.grid_size = grid_size
        self.max_row, self.max_col = grid_size

        # Define passenger and destination key locations on the grid
        self.locs = [(0, 0), (0, 4), (4, 0), (4, 3)]  # R, G, Y, B
        self.loc_names = ["R", "G", "Y", "B"]

        self.reset()

    def reset(self):
        # Randomly initialize taxi location
        self.taxi_row = random.randint(0, self.max_row - 1)
        self.taxi_col = random.randint(0, self.max_col - 1)

        # Passenger and Destination indices
        self.passenger_loc_idx = random.choice(range(len(self.locs)))
        # Destination must be different from Passenger starting location
        self.destination_loc_idx = random.choice(
            [i for i in range(len(self.locs)) if i != self.passenger_loc_idx]
        )

        self.passenger_row, self.passenger_col = self.locs[self.passenger_loc_idx]
        self.destination_row, self.destination_col = self.locs[self.destination_loc_idx]

        self.passenger_in_taxi = False
        self.done = False

        return self._get_state()

    def _get_state(self):
        # State representation:
        # (taxi_row, taxi_col, passenger_loc_idx, destination_loc_idx, passenger_status)
        # passenger_status: 0 = at pickup, 1 = in taxi
        passenger_status_int = 1 if self.passenger_in_taxi else 0
        return (
            self.taxi_row,
            self.taxi_col,
            self.passenger_loc_idx,
            self.destination_loc_idx,
            passenger_status_int
        )

    def is_wall(self, r1, c1, r2, c2):
        """Checks if there is a wall blocking transition from (r1, c1) to (r2, c2)."""
        # Vertical walls layout:
        # 1. Between Col 1 and 2 for Rows 0 & 1
        # 2. Between Col 0 and 1 for Rows 3 & 4
        # 3. Between Col 2 and 3 for Rows 3 & 4
        if r1 == r2:  # Horizontal movement (crossing vertical wall)
            c_min, c_max = min(c1, c2), max(c1, c2)
            if c_min == 1 and c_max == 2 and r1 in (0, 1):
                return True
            if c_min == 0 and c_max == 1 and r1 in (3, 4):
                return True
            if c_min == 2 and c_max == 3 and r1 in (3, 4):
                return True
        return False

    def step(self, action):
        """
        Actions:
        0 = South (Down)
        1 = North (Up)
        2 = East (Right)
        3 = West (Left)
        4 = Pick up
        5 = Drop off
        """
        done = False
        info = {"wall_collision": False, "invalid_action": False}

        # Target coordinates: passenger location if not picked up, otherwise destination
        target_row, target_col = (
            (self.passenger_row, self.passenger_col)
            if not self.passenger_in_taxi
            else (self.destination_row, self.destination_col)
        )
        
        # Calculate Manhattan distance before movement
        old_dist = abs(self.taxi_row - target_row) + abs(self.taxi_col - target_col)

        if action == 0:  # South
            if self.taxi_row < self.max_row - 1:
                new_row = self.taxi_row + 1
                if not self.is_wall(self.taxi_row, self.taxi_col, new_row, self.taxi_col):
                    self.taxi_row = new_row
                else:
                    info["wall_collision"] = True
            else:
                info["wall_collision"] = True
        elif action == 1:  # North
            if self.taxi_row > 0:
                new_row = self.taxi_row - 1
                if not self.is_wall(self.taxi_row, self.taxi_col, new_row, self.taxi_col):
                    self.taxi_row = new_row
                else:
                    info["wall_collision"] = True
            else:
                info["wall_collision"] = True
        elif action == 2:  # East
            if self.taxi_col < self.max_col - 1:
                new_col = self.taxi_col + 1
                if not self.is_wall(self.taxi_row, self.taxi_col, self.taxi_row, new_col):
                    self.taxi_col = new_col
                else:
                    info["wall_collision"] = True
            else:
                info["wall_collision"] = True
        elif action == 3:  # West
            if self.taxi_col > 0:
                new_col = self.taxi_col - 1
                if not self.is_wall(self.taxi_row, self.taxi_col, self.taxi_row, new_col):
                    self.taxi_col = new_col
                else:
                    info["wall_collision"] = True
            else:
                info["wall_collision"] = True
        elif action == 4:  # Pick up
            if (self.taxi_row, self.taxi_col) == (self.passenger_row, self.passenger_col) and not self.passenger_in_taxi:
                self.passenger_in_taxi = True
                reward = 20  # Reward for picking up passenger
            else:
                reward = -10  # Penalty for illegal pickup
                info["invalid_action"] = True
        elif action == 5:  # Drop off
            if (self.taxi_row, self.taxi_col) == (self.destination_row, self.destination_col) and self.passenger_in_taxi:
                self.passenger_in_taxi = False
                reward = 100  # Big reward for destination dropoff
                done = True
            else:
                reward = -10  # Penalty for illegal dropoff
                info["invalid_action"] = True

        # Calculate reward for movement actions (0-3) based on shaped distance
        if action in (0, 1, 2, 3):
            if info["wall_collision"]:
                reward = -5  # Hit a wall / boundary penalty
            else:
                new_dist = abs(self.taxi_row - target_row) + abs(self.taxi_col - target_col)
                if new_dist < old_dist:
                    reward = 1   # Positive move (moving closer to goal)
                else:
                    reward = -2  # Negative move (moving away or staying)

        self.done = done
        return self._get_state(), reward, done, info

    def get_grid_representation(self):
        """Returns cell-by-cell contents of the 5x5 grid for API communication."""
        grid = []
        for r in range(self.max_row):
            row_cells = []
            for c in range(self.max_col):
                cell_data = {
                    "row": r,
                    "col": c,
                    "is_taxi": (r == self.taxi_row and c == self.taxi_col),
                    "has_passenger": (not self.passenger_in_taxi and r == self.passenger_row and c == self.passenger_col),
                    "is_destination": (r == self.destination_row and c == self.destination_col),
                    "passenger_in_taxi": self.passenger_in_taxi,
                    "label": ""
                }
                
                # Assign labels for key stations
                for i, loc in enumerate(self.locs):
                    if (r, c) == loc:
                        cell_data["label"] = self.loc_names[i]
                
                row_cells.append(cell_data)
            grid.append(row_cells)
        return grid
