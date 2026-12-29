export interface VirtualInputState {
  moveX: number; // -1 (left) to +1 (right)
  moveY: number; // -1 (down) to +1 (up)
  sprint: boolean;
  passHeld: boolean;
  lobPassHeld: boolean;
  shootHeld: boolean;
  crossHeld: boolean;
  passJustReleased: boolean;
  lobPassJustReleased: boolean;
  shootJustReleased: boolean;
  crossJustReleased: boolean;
  switchJustPressed: boolean;
  dribbleJustPressed: boolean;
  oneTwoJustPressed: boolean;
}

export const virtualInput: VirtualInputState = {
  moveX: 0,
  moveY: 0,
  sprint: false,
  passHeld: false,
  lobPassHeld: false,
  shootHeld: false,
  crossHeld: false,
  passJustReleased: false,
  lobPassJustReleased: false,
  shootJustReleased: false,
  crossJustReleased: false,
  switchJustPressed: false,
  dribbleJustPressed: false,
  oneTwoJustPressed: false,
};
