// Absolute-time paths. Vehicle steering, wheel travel, heel strikes and train easing share one clock.
// Spring Street After Dark · See THIRD_PARTY.md.
import {PI,TAU,clamp,wrap} from './construction.js'

const cruiseSpeed = 8.2;
const stopMark = 12.3;
const trainWheelRadius = 0.375;
const dwell = 7.8;
const approach = 10.8;
const departure = 11.1;
const initialPhase = 3.2;
const carLength = 15.48;
const couplerSpacing = 15.87;
const servicePeriod = approach + dwell + departure;
// Symmetrical jerk ramps deliver continuous velocity and acceleration at the station.
function trainRamp(seconds, acceleration, ramp) {
  const accelSeconds = cruiseSpeed / acceleration;
  const totalSeconds = accelSeconds + ramp;
  if (seconds >= totalSeconds) return {
    x: cruiseSpeed * (seconds - totalSeconds * 0.5),
    v: cruiseSpeed,
    a: 0
  };
  const afterRamp = Math.max(seconds - ramp, 0);
  const afterCruise = Math.max(seconds - accelSeconds, 0);
  const jerk = acceleration / ramp;
  return {
    x: jerk * (seconds * seconds * seconds - afterRamp * afterRamp * afterRamp - afterCruise * afterCruise * afterCruise) / 6,
    v: jerk * (seconds * seconds - afterRamp * afterRamp - afterCruise * afterCruise) / 2,
    a: jerk * (seconds - afterRamp - afterCruise)
  };
}
function smoother(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * t * (10 + t * (-15 + 6 * t));
}
function sampleTrain(seconds) {
  const phase = ((seconds + initialPhase) % servicePeriod + servicePeriod) % servicePeriod - approach;
  const departing = phase > dwell;
  const arriving = phase < 0;
  const motion = arriving ? trainRamp(-phase, 1.01, 1.4) : departing ? trainRamp(phase - dwell, 1.07, 1.45) : {
    x: 0,
    v: 0,
    a: 0
  };
  const position = stopMark + (arriving ? -motion.x : motion.x);
  const open = smoother((phase - 0.45) / 1.63) * smoother((dwell - 0.85 - phase) / 1.86);
  return {
    x: position,
    velocity: motion.v,
    acceleration: arriving ? -motion.a : motion.a,
    angle: -position / trainWheelRadius,
    doors: open,
    sinceStop: phase,
    inView: position > -24.6 && position < 24.6 + carLength + couplerSpacing
  };
}
const halfWheelbase = 1.359;
const halfTrack = 0.794;
const tireRadius = 0.336;
const wheelbase = halfWheelbase * 2;
// Integrate curvature at the rear axle. Each wheel follows a different arc.
function turn(axis, direction, lane, end, radius, transition = 2.28) {
  const length = PI * 0.5 * radius + transition;
  const samples = 1024;
  const step = length / samples;
  const path = [];
  const smoothStep = distance => distance * distance * (3 - 2 * distance);
  const curvature = distance => direction / radius * smoothStep(clamp(Math.min(distance, length - distance) / transition, 0, 1));
  const state = [0, 0, axis === "x" ? 0 : -PI * 0.5, 0, 0, 0, 0];
  path.push(state.slice());
  for (let i = 0; i < samples; i++) {
    const bend = curvature((i + 0.5) * step);
    const heading = state[2] + bend * step * 0.5;
    state[0] += step * Math.cos(heading);
    state[1] -= step * Math.sin(heading);
    state[2] += bend * step;
    for (let wheel = 0; wheel < 4; wheel++) {
      const side = wheel % 2 ? 1 : -1;
      const front = wheel > 1;
      state[wheel + 3] += step * Math.hypot(1 + side * halfTrack * bend, front ? wheelbase * bend : 0);
    }
    path.push(state.slice());
  }
  const startX = axis === "x" ? end - state[0] : lane;
  const startZ = axis === "x" ? lane : end - state[1];
  const entry = (axis === "x" ? startX : startZ) + halfWheelbase;
  const exit = entry + length;
  return {
    entry,
    exit,
    sample(distance) {
      const along = distance - entry;
      const sampleIndex = clamp(along / step, 0, samples);
      const base = Math.min(Math.floor(sampleIndex), samples - 1);
      const prev = path[base];
      const next = path[base + 1];
      const read = slot => prev[slot] + (next[slot] - prev[slot]) * (sampleIndex - base);
      const yaw = read(2);
      const straightTravel = Math.min(0, along) + Math.max(0, along - length);
      const x = startX + read(0) + (straightTravel + halfWheelbase) * Math.cos(yaw);
      const z = startZ + read(1) - (straightTravel + halfWheelbase) * Math.sin(yaw);
      return {
        x,
        z,
        yaw,
        k: curvature(along),
        odometer: [0, 1, 2, 3].map(slot => entry + read(3 + slot) + straightTravel)
      };
    }
  };
}
const straight = (lane, direction) => ({
  sample: distance => ({
    x: lane,
    z: direction * distance,
    yaw: -direction * PI * 0.5,
    k: 0,
    odometer: [distance, distance, distance, distance]
  })
});
const integrateSpeed = t => t * t * t * (1 - 0.5 * t);
function speedRamp(elapsed, from, to, duration) {
  const fraction = clamp(elapsed / duration, 0, 1);
  return {
    ds: from * elapsed + (to - from) * (duration * integrateSpeed(fraction) + Math.max(0, elapsed - duration)),
    speed: from + (to - from) * fraction * fraction * (3 - 2 * fraction),
    accel: (to - from) * 6 * fraction * (1 - fraction) / duration
  };
}
function stopAtLight(stop, arrive, depart, inSpeed, turnSpeed, turn, outSpeed = 5.75) {
  const brakeTime = inSpeed * 0.59;
  const accelTime = turnSpeed * 0.61;
  const exitTime = depart + accelTime * 0.5 + (turn.exit - stop) / turnSpeed;
  return time => {
    if (time < arrive) {
      const deceleration = speedRamp(arrive - time, 0, inSpeed, brakeTime);
      return {
        s: stop - deceleration.ds,
        v: deceleration.speed,
        a: -deceleration.accel,
        brake: clamp((brakeTime - arrive + time) * 7, 0, 1)
      };
    }
    if (time < depart) return {
      s: stop,
      v: 0,
      a: 0,
      brake: clamp((depart - time) * 8, 0, 1)
    };
    const motion = time < exitTime ? speedRamp(time - depart, 0, turnSpeed, accelTime) : speedRamp(time - exitTime, turnSpeed, outSpeed, (outSpeed - turnSpeed) * 0.77);
    return {
      s: (time < exitTime ? stop : turn.exit) + motion.ds,
      v: motion.speed,
      a: motion.accel,
      brake: 0
    };
  };
}
function yieldAtCorner(start, inSpeed, turnSpeed, turn, outSpeed = 5.66) {
  const brakeTime = Math.max(1.24, (inSpeed - turnSpeed) * 0.8);
  const brakeAt = (turn.entry - start - (turnSpeed + inSpeed) * 0.5 * brakeTime) / inSpeed;
  const exitTime = brakeAt + brakeTime + (turn.exit - turn.entry) / turnSpeed;
  return time => {
    const motion = time < exitTime ? speedRamp(time - brakeAt, inSpeed, turnSpeed, brakeTime) : speedRamp(time - exitTime, turnSpeed, outSpeed, (outSpeed - turnSpeed) * 0.77);
    return {
      s: (time < exitTime ? start + brakeAt * inSpeed : turn.exit) + motion.ds,
      v: motion.speed,
      a: motion.accel,
      brake: clamp(-motion.accel * 1.45, 0, 1)
    };
  };
}
function trafficRoutes() {
  const leftTurn = turn("x", 1, 11.92, 19.56, 6.55, 2.55);
  const rightTurn = turn("x", -1, 11.92, 17.45, 4.42, 1.94);
  const crossTurn = turn("z", -1, 17.28, 8.81, 4.42, 1.94);
  const north = straight(19.93, -1);
  const south = straight(17.28, 1);
  const cruise = (start, velocity) => seconds => ({
    s: start + velocity * seconds,
    v: velocity,
    a: 0,
    brake: 0
  });
  const routes = [];
  function add(route, paint, wagon, start, motion) {
    const phase = route === leftTurn || route === rightTurn ? 0 : 12;
    routes.push({
      paint,
      wagon,
      phase,
      route,
      start,
      sample(seconds) {
        const epoch = wrap(seconds - phase - start, 24) + start;
        const speed = motion(epoch);
        const point = route.sample(speed.s);
        const wheels = point.odometer.map((distance, index) => ({
          steer: index > 1 ? Math.atan2(wheelbase * point.k, 1 + (index % 2 ? 1 : -1) * halfTrack * point.k) : 0,
          roll: -distance / tireRadius
        }));
        return {
          ...speed,
          ...point,
          epoch,
          wheels,
          visible: Math.abs(point.x) < 30.4 && Math.abs(point.z) < 21.4
        };
      }
    });
  }
  add(rightTurn, 2241873, true, -16.6, stopAtLight(8.44, -7.94, 0.19, 6.18, 2.64, rightTurn));
  add(leftTurn, 16755971, false, -7.55, yieldAtCorner(-5.84, 3.92, 3.22, leftTurn));
  add(leftTurn, 10397358, false, -5.45, yieldAtCorner(-18.5, 4.72, 3.22, leftTurn));
  add(leftTurn, 2304306, false, -2.2, yieldAtCorner(-33.52, 5.43, 3.22, leftTurn));
  add(crossTurn, 2304306, false, -9.2, stopAtLight(0.31, -3.16, 0.28, 5.56, 2.63, crossTurn));
  add(crossTurn, 14343128, true, -6.72, stopAtLight(-6.09, -1.8, 0.92, 5.56, 2.63, crossTurn));
  add(crossTurn, 6952728, false, -3.81, stopAtLight(-12.49, -0.48, 1.54, 5.56, 2.63, crossTurn));
  add(south, 2241873, false, 1.6, cruise(-43.16, 4.31));
  add(north, 10397358, false, -1.5, cruise(-19.85, 4.62));
  add(north, 16755971, false, 2, cruise(-37.16, 4.82));
  add(north, 2304306, true, 5.5, cruise(-52.4, 4.96));
  return routes;
}
// Heel contact is sampled at a fixed point on the path through the stance phase.
function walkLoop(axis, start, end, center, radius, elevation, pace) {
  const length = end - start;
  const arc = PI * radius;
  const perimeter = 2 * (length + arc);
  const path = [];
  const samples = 1536;
  const smoothStep = value => {
    const t = clamp(value, 0, 1)
    return t*t*(3-2*t)
  }
  // Coordinates along and across the pavement, including the two U-turns.
  function pointAt(distance) {
    let along, across
    if(distance < length){
      along=start+distance
      across=-radius
    }else if(distance < length + arc){
      const theta=(distance-length)/radius
      along=end+radius*Math.sin(theta)
      across=-radius*Math.cos(theta)
    }else if(distance < 2*length+arc){
      along=end-(distance-length-arc)
      across=radius
    }else{
      const theta=PI+(distance-2*length-arc)/radius
      along=start+radius*Math.sin(theta)
      across=-radius*Math.cos(theta)
    }
    if(axis==='x'&&elevation>0){
      const skirt=(a,b)=>smoothStep((along-a+1.65)/1.65)*smoothStep((b+1.65-along)/1.65)
      const diversion=Math.max(skirt(-15.94,-12.88),skirt(-4.23,-1.29),skirt(5.13,8.54))
      across+=diversion*(across<0?.432:.266)+.014*skirt(5.13,8.12)
    }
    const toCorner=Math.max(0,Math.min(end-along,along-start))
    const speed=pace*(.52+.48*smoothStep(toCorner/1.34))
    return axis==='x'?{x:along,z:center+across,v:speed}:{x:center-across,z:along,v:speed}
  }
  // Integrate travel time once, then binary-search it when sampling out of order.
  let duration = 0;
  for (let i = 0; i <= samples; i++) {
    const point = pointAt(i * perimeter / samples);
    const neighbor = path[i - 1];
    if (i) {
      duration += 2 * Math.hypot(neighbor.x - point.x, neighbor.z - point.z) / (neighbor.v + point.v);
    }
    path.push({
      ...point,
      t: duration
    });
  }
  for (let i = 0; i <= samples; i++) {
    const point = path[wrap(i - 2, samples)];
    const neighbor = path[wrap(i + 2, samples)];
    path[i].yaw = Math.atan2(point.z - neighbor.z, neighbor.x - point.x);
  }
  return {
    duration,
    sample(seconds) {
      const time = wrap(seconds, duration);
      let lo = 0;
      let hi = samples;
      while (hi - lo > 1) {
        const mid = lo + hi >> 1;
        if (path[mid].t > time) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      const left = path[lo];
      const right = path[hi];
      const weight = (time - left.t) / (right.t - left.t);
      return {
        x: left.x + (right.x - left.x) * weight,
        z: left.z + (right.z - left.z) * weight,
        y: elevation,
        yaw: left.yaw + wrapAngle(right.yaw - left.yaw) * weight
      };
    }
  };
}
const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
function pedestrianRoutes() {
  const plans = [];
  function walk(parameters, phases) {
    const route = walkLoop(...parameters);
    for (let phase of phases) plans.push({
      route,
      phase
    });
  }
  walk(["x", -21.93, 11.77, 5.18, 0.415, 0.1401, 1.22], [0.031, 0.121, 0.2, 0.228, 0.34, 0.451, 0.549, 0.667, 0.719, 0.811, 0.912]);
  walk(["z", -13.32, 3.25, 13.213, 0.412, 0.1401, 1.105], [0.104, 0.185, 0.354, 0.515, 0.743, 0.914]);
  walk(["x", -20.16, 20.01, 9.028, 0.949, -5.397, 1.19], [0.003, 0.193, 0.338, 0.623, 0.847]);
  const wait = (x, z, yaw, flag = "wait") => plans.push({
    fixed: {
      x,
      y: -5.397,
      z,
      yaw
    },
    flag
  });
  wait(-15.52, 10.76, -1.86);
  wait(-10.47, 10.74, -1.8, "phone");
  wait(-3.47, 10.74, -2.02);
  wait(2.16, 10.76, -1.22, "phone");
  wait(8.82, 10.74, -1.69);
  wait(15.74, 10.74, -1.66, "phone");
  wait(18.19, 10.74, -2.1);
  for (let x of [-9.1, -7.9, 6.1, 17.7]) wait(x, 6.64, -PI / 2, "seat");
  return plans.map((plan, index) => {
    const scale = plan.flag === "seat" ? 1 : 0.921 + 0.143 * (0.5 + 0.5 * Math.sin(3.47 * index + 0.15));
    const strideTime = 1.033 * scale + (index % 3 - 0.9) * 0.033;
    const pose = seconds => plan.fixed || plan.route.sample(seconds + plan.phase * plan.route.duration + 0.085 * Math.sin(seconds * 0.65 + index));
    const contact = (seconds, side) => {
      const body = pose(seconds);
      const lateral = 0.087 * side * scale;
      return {
        x: body.x + lateral * Math.sin(body.yaw),
        z: body.z + lateral * Math.cos(body.yaw),
        yaw: body.yaw
      };
    };
    return {
      ...plan,
      scale,
      pose,
      sample(seconds) {
        const body = pose(seconds);
        const phase = wrap(seconds / strideTime + index * 1.617, 1);
        const feet = [-1, 1].map(side => {
          const cycle = wrap(phase + (side === 1 ? 0.5 : 0), 1);
          if (plan.fixed) return {
            q: cycle,
            fx: plan.flag === "seat" ? 0.47 : 0.071 * side,
            fz: 0.101 * side,
            fy: 0.086,
            yaw: 0,
            pitch: 0
          };
          const plantTime = seconds + (0.282 - cycle) * strideTime;
          const plant = contact(plantTime, side);
          const next = contact(plantTime + strideTime, side);
          const swing = clamp((cycle - 0.564) / 0.436, 0, 1);
          const weight = swing * swing * (3 - 2 * swing);
          const footX = plant.x + (next.x - plant.x) * weight;
          const footZ = plant.z + (next.z - plant.z) * weight;
          const dx = (footX - body.x) / scale;
          const dz = (footZ - body.z) / scale;
          const localX = dx * Math.cos(body.yaw) - dz * Math.sin(body.yaw);
          const localZ = dx * Math.sin(body.yaw) + dz * Math.cos(body.yaw);
          const yaw = wrapAngle(plant.yaw + wrapAngle(next.yaw - plant.yaw) * weight - body.yaw);
          const lift = Math.sin(PI * swing) ** 2;
          const pitch = -0.395 * Math.sin(TAU * swing) * lift;
          return {
            q: cycle,
            fx: localX,
            fz: localZ,
            fy: 0.086 + (0.108 + 0.025 * Math.cos(PI * swing)) * lift,
            pitch,
            yaw,
            planted: swing === 0
          };
        });
        return {
          ...body,
          phase,
          feet
        };
      }
    };
  });
}
export { trainWheelRadius, carLength,couplerSpacing,smoother,sampleTrain,halfWheelbase,halfTrack,tireRadius,trafficRoutes,pedestrianRoutes }
