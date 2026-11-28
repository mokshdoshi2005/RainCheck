// Phone tilt -> ticket movement. Needs HTTPS and a motion sensor.
const TILT = {
  range: 20,     // degrees of phone tilt for full ticket tilt; lower = more sensitive
  directionX: 1, // set to -1 to reverse left/right
  directionY: 1, // set to -1 to reverse up/down
};

function addPhoneTilt(ticket) {
  if (!ticket.steerTo) return; // reduced motion is on
  if (!matchMedia('(pointer: coarse)').matches) return; // phones and tablets only

  const button = document.createElement('button');
  button.className = 'tilt-button';
  button.type = 'button';
  button.textContent = 'Enable tilt';
  button.hidden = true;
  document.body.append(button);

  const unavailable = () => {
    button.textContent = 'Tilt unavailable here. Drag the ticket instead.';
    button.disabled = true;
    button.hidden = false;
  };
  if (!window.DeviceOrientationEvent) return unavailable();

  const RAD = Math.PI / 180;
  const wrap = (deg) => ((deg + 540) % 360) - 180;
  let base = null, received = false;

  function onTilt(e) {
    if (e.beta === null || e.gamma === null) return;
    received = true;
    button.hidden = true;
    const b = e.beta * RAD, g = e.gamma * RAD;
    // Angles from the direction of gravity. Raw gamma jumps when a phone is upright.
    const roll = Math.asin(Math.cos(b) * Math.sin(g)) / RAD;
    const pitch = Math.atan2(Math.sin(b), Math.cos(b) * Math.cos(g)) / RAD;
    base = base || { roll, pitch }; // however you first hold it counts as flat
    const dr = roll - base.roll, dp = wrap(pitch - base.pitch);
    // Swap axes when the screen is rotated.
    const angle = ((screen.orientation?.angle ?? window.orientation ?? 0) + 360) % 360;
    const [x, y] = { 90: [dp, -dr], 180: [-dr, -dp], 270: [-dp, dr] }[angle] || [dr, dp];
    ticket.steerTo(x / TILT.range * TILT.directionX, y / TILT.range * TILT.directionY);
  }

  const recalibrate = () => { base = null; };
  addEventListener('orientationchange', recalibrate);
  screen.orientation?.addEventListener('change', recalibrate);
  document.addEventListener('visibilitychange', recalibrate);

  function listen() {
    addEventListener('deviceorientation', onTilt);
    setTimeout(() => { if (!received) unavailable(); }, 2000);
  }

  // iPhone/iPad: permission must be requested from a tap.
  if (typeof DeviceOrientationEvent.requestPermission !== 'function') return listen();
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      if (await DeviceOrientationEvent.requestPermission() !== 'granted') return unavailable();
      button.hidden = true;
      listen();
    } catch {
      unavailable();
    }
  });
}
