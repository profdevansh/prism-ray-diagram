// Prism Optics Simulator Engine | Lead Developer: Devansh Mittal
const canvas = document.getElementById('opticsCanvas');
const ctx = canvas.getContext('2d');

// DOM elements (lookups are made safely)
const prismAngleSlider = document.getElementById('prismAngle');
const prismAngleVal = document.getElementById('prismAngleVal');
const refractiveIndexSlider = document.getElementById('refractiveIndex');
const refractiveIndexVal = document.getElementById('refractiveIndexVal');
const incidentAngleSlider = document.getElementById('incidentAngle');
const incidentAngleVal = document.getElementById('incidentAngleVal');

const valCritical = document.getElementById('valCritical');
const valIncidence = document.getElementById('valIncidence');
const valRefraction1 = document.getElementById('valRefraction1');
const valIncidence2 = document.getElementById('valIncidence2');
const valEmergence = document.getElementById('valEmergence');
const valDeviation = document.getElementById('valDeviation');

const statusBadge = document.getElementById('statusBadge');
const physicsExplanation = document.getElementById('physicsExplanation');

const showNormalsCheckbox = document.getElementById('showNormals');
const showExtensionsCheckbox = document.getElementById('showExtensions');
const showLabelsCheckbox = document.getElementById('showLabels');
const colorButtons = document.querySelectorAll('.color-btn');

// App variables (initialized with safe physical defaults in case DOM is not fully ready)
let A_deg = 60;
let n = 1.50;
let i_deg = 45.0;
let f_entry = 0.5; // fraction along left face [0.1, 0.9]

// Fixed styling parameters
const beamWidth = 3.5;
const baseGlowStrength = 14;

let rayColor = '#00ff66';
let rayGlow = 'rgba(0, 255, 102, 0.6)';

let showNormals = showNormalsCheckbox ? showNormalsCheckbox.checked : true;
let showExtensions = showExtensionsCheckbox ? showExtensionsCheckbox.checked : true;
let showLabels = showLabelsCheckbox ? showLabelsCheckbox.checked : true;

// Dragging states
let isDraggingApex = false;
let isDraggingEntry = false;
const handleRadius = 8;
const clickRadius = 15;

// Rotate a 2D vector by angleRad
function rotateVector(v, angleRad) {
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    return {
        x: v.x * cos - v.y * sin,
        y: v.x * sin + v.y * cos
    };
}

// Find boundary intersection of a ray
function getCanvasIntersection(start, dir) {
    // Safety check for NaN or division by zero
    if (!dir || isNaN(dir.x) || isNaN(dir.y) || (dir.x === 0 && dir.y === 0)) {
        return { x: start.x, y: start.y };
    }
    const t_left = dir.x < 0 ? (0 - start.x) / dir.x : Infinity;
    const t_right = dir.x > 0 ? (canvas.width - start.x) / dir.x : Infinity;
    const t_top = dir.y < 0 ? (0 - start.y) / dir.y : Infinity;
    const t_bottom = dir.y > 0 ? (canvas.height - start.y) / dir.y : Infinity;
    
    const t = Math.min(t_left, t_right, t_top, t_bottom);
    return {
        x: start.x + (isFinite(t) ? t : 0) * dir.x,
        y: start.y + (isFinite(t) ? t : 0) * dir.y
    };
}

// Get Vertices of the prism based on apex angle A
function getPrismVertices() {
    const w_canvas = canvas.width || 800;
    const h_canvas = canvas.height || 500;
    
    const x_c = w_canvas / 2;
    const y_c = h_canvas / 2;
    
    const A_rad = A_deg * Math.PI / 180;
    
    // Fit the prism inside a bounding box of maxW x maxH
    const maxW = w_canvas * 0.70;
    const maxH = h_canvas * 0.65;
    
    const triangleAspect = 2 * Math.tan(A_rad / 2);
    const boxAspect = maxW / maxH;
    
    let B, H;
    if (triangleAspect > boxAspect) {
        B = maxW;
        H = B / (2 * Math.tan(A_rad / 2));
    } else {
        H = maxH;
        B = 2 * H * Math.tan(A_rad / 2);
    }
    
    // Centroid vertical positioning: centroid at y_c
    const y_apex = y_c - (2/3) * H;
    const y_base = y_c + (1/3) * H;
    
    const P1 = { x: x_c, y: y_apex }; // apex
    const P3 = { x: x_c + B/2, y: y_base }; // bottom-right
    const P2 = { x: x_c - B/2, y: y_base }; // bottom-left
    
    return [P1, P3, P2]; // Clockwise: P1 -> P3 -> P2 -> P1
}

// Ray-Segment Intersection
function getLineIntersection(start, dir, A, B) {
    const dx = dir.x;
    const dy = dir.y;
    const vx = B.x - A.x;
    const vy = B.y - A.y;
    
    const D = dy * vx - dx * vy;
    if (Math.abs(D) < 1e-9) return null;
    
    const t = (vx * (A.y - start.y) - vy * (A.x - start.x)) / D;
    const u = (dx * (A.y - start.y) - dy * (A.x - start.x)) / D;
    
    if (t > 1e-4 && u >= 0 && u <= 1) {
        return {
            point: { x: start.x + t * dx, y: start.y + t * dy },
            t: t,
            u: u
        };
    }
    return null;
}

// Helper to draw angle arcs
function drawAngleArc(center, startVec, endVec, radius, label, color) {
    let a1 = Math.atan2(startVec.y, startVec.x);
    let a2 = Math.atan2(endVec.y, endVec.x);
    
    let diff = a2 - a1;
    while (diff < -Math.PI) { diff += 2 * Math.PI; a2 += 2 * Math.PI; }
    while (diff > Math.PI) { diff -= 2 * Math.PI; a2 -= 2 * Math.PI; }
    
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, a1, a2, diff < 0);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([]);
    ctx.stroke();
    
    // Position label near the bisection of the angle
    const bisectAngle = a1 + diff / 2;
    const textDist = radius + 15;
    const textX = center.x + textDist * Math.cos(bisectAngle);
    const textY = center.y + textDist * Math.sin(bisectAngle);
    
    ctx.fillStyle = '#f8fafc';
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, textX, textY);
}

// Draw an arrowhead on a segment
function drawArrow(p1, p2, color, glowColor, width) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 30) return; // don't draw arrows on tiny segments
    
    const mx = p1.x + dx * 0.5;
    const my = p1.y + dy * 0.5;
    
    const angle = Math.atan2(dy, dx);
    const arrowSize = 6 + width * 0.5;
    
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(angle);
    
    ctx.beginPath();
    ctx.moveTo(-arrowSize, -arrowSize * 0.6);
    ctx.lineTo(0, 0);
    ctx.lineTo(-arrowSize, arrowSize * 0.6);
    ctx.strokeStyle = color;
    ctx.lineWidth = width * 0.85;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowBlur = 4;
    ctx.shadowColor = glowColor;
    ctx.setLineDash([]);
    ctx.stroke();
    
    ctx.restore();
}

// Draw technical grid background manually on canvas
function drawGrid() {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.012)';
    ctx.lineWidth = 1;
    
    const gridSize = 40;
    for (let x = 0; x < canvas.width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }
    
    // Draw subtle center alignment marks
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, canvas.height / 2 - 20);
    ctx.lineTo(canvas.width / 2, canvas.height / 2 + 20);
    ctx.moveTo(canvas.width / 2 - 20, canvas.height / 2);
    ctx.lineTo(canvas.width / 2 + 20, canvas.height / 2);
    ctx.stroke();
}

// Main Draw Function (called on animation frames)
function draw() {
    // If canvas width or height is 0, wait for ResizeObserver to update it
    if (canvas.width === 0 || canvas.height === 0) return;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // 1. Draw Grid lines
    drawGrid();
    
    const vertices = getPrismVertices();
    const P1 = vertices[0]; // apex
    const P3 = vertices[1]; // bottom-right
    const P2 = vertices[2]; // bottom-left
    
    // Entry point on left face (P2 -> P1)
    const E = {
        x: P2.x + f_entry * (P1.x - P2.x),
        y: P2.y + f_entry * (P1.y - P2.y)
    };
    
    // Face normals
    const v_left = { x: P1.x - P2.x, y: P1.y - P2.y };
    const leftLen = Math.hypot(v_left.x, v_left.y);
    if (leftLen === 0) return; // avoid division by zero
    
    const n_left_out = { x: v_left.y / leftLen, y: -v_left.x / leftLen };
    const n_left_in = { x: -v_left.y / leftLen, y: v_left.x / leftLen };
    
    const v_right = { x: P3.x - P1.x, y: P3.y - P1.y };
    const rightLen = Math.hypot(v_right.x, v_right.y);
    if (rightLen === 0) return;
    
    const n_right_out = { x: v_right.y / rightLen, y: -v_right.x / rightLen };
    
    // Incident direction
    const i_rad = i_deg * Math.PI / 180;
    const d_inc = rotateVector(n_left_in, -i_rad);
    const S_inc = getCanvasIntersection(E, { x: -d_inc.x, y: -d_inc.y });
    
    // Refraction at 1st face
    const cos_theta1 = -(d_inc.x * n_left_out.x + d_inc.y * n_left_out.y);
    const eta1 = 1.0 / n;
    const sin2_theta1 = 1 - cos_theta1 * cos_theta1;
    const sin2_theta2 = eta1 * eta1 * sin2_theta1;
    const r1_rad = Math.asin(Math.sqrt(Math.max(0, sin2_theta2)));
    const r1_deg = r1_rad * 180 / Math.PI;
    
    const term1 = Math.sqrt(Math.max(0, 1 - sin2_theta2));
    const d_refr = {
        x: eta1 * d_inc.x + (eta1 * cos_theta1 - term1) * n_left_out.x,
        y: eta1 * d_inc.y + (eta1 * cos_theta1 - term1) * n_left_out.y
    };
    
    const path = [S_inc, E];
    const normalLines = [
        { pt: E, normal: n_left_out, length: 60, label: 'N₁' }
    ];
    const interactions = [];
    
    let currentPoint = E;
    let currentDir = d_refr;
    let hasExited = false;
    let t_critical = Math.asin(1.0 / n) * 180 / Math.PI;
    
    // Tracing ray
    for (let bounce = 0; bounce < 10; bounce++) {
        let minT = Infinity;
        let hitEdge = -1;
        let hitPoint = null;
        let hitNormal = null;
        
        for (let k = 0; k < 3; k++) {
            const A = vertices[k];
            const B = vertices[(k + 1) % 3];
            const intersect = getLineIntersection(currentPoint, currentDir, A, B);
            if (intersect) {
                if (intersect.t < minT) {
                    minT = intersect.t;
                    hitEdge = k;
                    hitPoint = intersect.point;
                    
                    const vx = B.x - A.x;
                    const vy = B.y - A.y;
                    const len = Math.hypot(vx, vy);
                    hitNormal = { x: vy / len, y: -vx / len };
                }
            }
        }
        
        if (hitEdge === -1) {
            const borderPt = getCanvasIntersection(currentPoint, currentDir);
            path.push(borderPt);
            break;
        }
        
        path.push(hitPoint);
        
        const cos_theta1_exit = currentDir.x * hitNormal.x + currentDir.y * hitNormal.y;
        const sin2_theta1_exit = Math.max(0, 1 - cos_theta1_exit * cos_theta1_exit);
        const eta_exit = n;
        const sin2_theta2_exit = eta_exit * eta_exit * sin2_theta1_exit;
        
        normalLines.push({
            pt: hitPoint,
            normal: hitNormal,
            length: 60,
            label: 'N' + (normalLines.length + 1)
        });
        
        if (sin2_theta2_exit > 1.0) {
            const d_refl = {
                x: currentDir.x - 2 * cos_theta1_exit * hitNormal.x,
                y: currentDir.y - 2 * cos_theta1_exit * hitNormal.y
            };
            interactions.push({
                type: 'TIR',
                point: hitPoint,
                edge: hitEdge,
                angle_inc: Math.acos(Math.max(-1, Math.min(1, cos_theta1_exit))) * 180 / Math.PI
            });
            currentPoint = hitPoint;
            currentDir = d_refl;
        } else {
            const term_exit = Math.sqrt(Math.max(0, 1 - sin2_theta2_exit));
            const d_exit = {
                x: eta_exit * currentDir.x - (eta_exit * cos_theta1_exit - term_exit) * hitNormal.x,
                y: eta_exit * currentDir.y - (eta_exit * cos_theta1_exit - term_exit) * hitNormal.y
            };
            const finalExit = getCanvasIntersection(hitPoint, d_exit);
            path.push(finalExit);
            interactions.push({
                type: 'Refraction',
                point: hitPoint,
                edge: hitEdge,
                angle_inc: Math.acos(Math.max(-1, Math.min(1, cos_theta1_exit))) * 180 / Math.PI,
                angle_ref: Math.asin(Math.sqrt(sin2_theta2_exit)) * 180 / Math.PI,
                dir_exit: d_exit
            });
            hasExited = true;
            break;
        }
    }
    
    // --- CANVAS RENDERING ---
    
    // 2. Draw normals
    if (showNormals) {
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([6, 5]);
        
        normalLines.forEach(line => {
            ctx.beginPath();
            ctx.moveTo(line.pt.x - line.normal.x * line.length, line.pt.y - line.normal.y * line.length);
            ctx.lineTo(line.pt.x + line.normal.x * line.length, line.pt.y + line.normal.y * line.length);
            ctx.stroke();
            
            if (showLabels) {
                ctx.fillStyle = '#64748b';
                ctx.font = '500 10px "JetBrains Mono", monospace';
                ctx.fillText(line.label, line.pt.x - line.normal.x * (line.length + 8), line.pt.y - line.normal.y * (line.length + 8));
            }
        });
    }
    
    // 3. Draw ray extensions
    let deviationAngle = 0;
    let showingDeviation = false;
    let devPoint = null;
    
    if (showExtensions && hasExited && interactions.length > 0) {
        const exitInter = interactions[interactions.length - 1];
        if (exitInter.type === 'Refraction') {
            const Ex = exitInter.point;
            const d_exit = exitInter.dir_exit;
            
            const cx = Ex.x - E.x;
            const cy = Ex.y - E.y;
            const det = d_exit.x * d_inc.y - d_inc.x * d_exit.y;
            
            if (Math.abs(det) > 1e-4) {
                const t = (d_exit.x * cy - d_exit.y * cx) / det;
                devPoint = {
                    x: E.x + t * d_inc.x,
                    y: E.y + t * d_inc.y
                };
                
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
                ctx.lineWidth = 1.25;
                ctx.setLineDash([4, 4]);
                
                ctx.beginPath();
                ctx.moveTo(E.x, E.y);
                ctx.lineTo(devPoint.x, devPoint.y);
                ctx.stroke();
                
                ctx.beginPath();
                ctx.moveTo(Ex.x, Ex.y);
                ctx.lineTo(devPoint.x, devPoint.y);
                ctx.stroke();
                
                const cos_dev = d_inc.x * d_exit.x + d_inc.y * d_exit.y;
                deviationAngle = Math.acos(Math.max(-1, Math.min(1, cos_dev))) * 180 / Math.PI;
                showingDeviation = true;
                
                if (showLabels && devPoint.x > 0 && devPoint.x < canvas.width && devPoint.y > 0 && devPoint.y < canvas.height) {
                    drawAngleArc(devPoint, d_inc, d_exit, 30, `δ = ${deviationAngle.toFixed(1)}°`, '#f59e0b');
                }
            }
        }
    }
    
    // 4. Draw Prism (with visual frosted glass layered borders)
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(P1.x, P1.y);
    ctx.lineTo(P3.x, P3.y);
    ctx.lineTo(P2.x, P2.y);
    ctx.closePath();
    
    const grad = ctx.createLinearGradient(P1.x, P1.y, P2.x, P2.y);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.35)');
    grad.addColorStop(1, 'rgba(7, 10, 18, 0.7)');
    ctx.fillStyle = grad;
    ctx.fill();
    
    // Layer 1: thick soft glowing border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 6;
    ctx.stroke();
    
    // Layer 2: thin high contrast highlight border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    
    // 5. Draw Pulsing Light Ray Path
    const pulseFactor = 1.0 + 0.12 * Math.sin(Date.now() / 150);
    const dynamicGlow = baseGlowStrength * pulseFactor;
    
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(path[0].x, path[0].y);
    for (let i = 1; i < path.length; i++) {
        ctx.lineTo(path[i].x, path[i].y);
    }
    
    ctx.strokeStyle = rayColor;
    ctx.lineWidth = beamWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowBlur = dynamicGlow;
    ctx.shadowColor = rayGlow;
    ctx.setLineDash([]);
    ctx.stroke();
    ctx.restore();
    
    // Draw arrows
    for (let i = 0; i < path.length - 1; i++) {
        drawArrow(path[i], path[i+1], rayColor, rayGlow, beamWidth);
    }
    
    // 6. Draw dynamic angle arcs & math labels
    if (showLabels) {
        const incoming_back = { x: -d_inc.x, y: -d_inc.y };
        drawAngleArc(E, incoming_back, n_left_out, 30, `i₁ = ${Math.abs(i_deg).toFixed(1)}°`, '#cbd5e1');
        drawAngleArc(E, d_refr, n_left_in, 25, `r₁ = ${r1_deg.toFixed(1)}°`, '#10b981');
        
        if (interactions.length > 0) {
            const firstHit = interactions[0];
            const pt = firstHit.point;
            const hitNormalLine = normalLines[1];
            
            if (hitNormalLine) {
                const n_out = hitNormalLine.normal;
                const n_in = { x: -n_out.x, y: -n_out.y };
                const r_in_back = { x: -d_refr.x, y: -d_refr.y };
                
                if (firstHit.type === 'Refraction') {
                    drawAngleArc(pt, r_in_back, n_in, 25, `r₂ = ${firstHit.angle_inc.toFixed(1)}°`, '#10b981');
                    drawAngleArc(pt, firstHit.dir_exit, n_out, 30, `i₂ = ${firstHit.angle_ref.toFixed(1)}°`, '#cbd5e1');
                } else if (firstHit.type === 'TIR') {
                    drawAngleArc(pt, r_in_back, n_in, 25, `r₂ = ${firstHit.angle_inc.toFixed(1)}°`, '#10b981');
                    
                    const d_refl_dir = {
                        x: d_refr.x - 2 * (d_refr.x * n_out.x + d_refr.y * n_out.y) * n_out.x,
                        y: d_refr.y - 2 * (d_refr.x * n_out.x + d_refr.y * n_out.y) * n_out.y
                    };
                    drawAngleArc(pt, d_refl_dir, n_in, 25, `r_refl = ${firstHit.angle_inc.toFixed(1)}°`, '#ef4444');
                }
            }
        }
    }
    
    // 7. Interactive Handles
    // Apex Handle
    ctx.beginPath();
    ctx.arc(P1.x, P1.y, handleRadius, 0, 2 * Math.PI);
    ctx.fillStyle = isDraggingApex ? '#ffffff' : 'rgba(255, 255, 255, 0.4)';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.shadowBlur = 8;
    ctx.shadowColor = 'rgba(255, 255, 255, 0.5)';
    ctx.fill();
    ctx.stroke();
    
    // Entry Handle
    ctx.beginPath();
    ctx.arc(E.x, E.y, handleRadius, 0, 2 * Math.PI);
    ctx.fillStyle = isDraggingEntry ? rayColor : 'rgba(255, 255, 255, 0.2)';
    ctx.strokeStyle = rayColor;
    ctx.lineWidth = 2;
    ctx.shadowBlur = 8;
    ctx.shadowColor = rayGlow;
    ctx.fill();
    ctx.stroke();
    
    ctx.shadowBlur = 0;
    
    // 8. Update Dashboard Panel
    if (valCritical) valCritical.textContent = t_critical.toFixed(1) + '°';
    if (valIncidence) valIncidence.textContent = i_deg.toFixed(1) + '°';
    if (valRefraction1) valRefraction1.textContent = r1_deg.toFixed(1) + '°';
    
    if (interactions.length > 0) {
        const firstHit = interactions[0];
        if (valIncidence2) valIncidence2.textContent = firstHit.angle_inc.toFixed(1) + '°';
        
        if (firstHit.type === 'Refraction') {
            if (statusBadge) {
                statusBadge.className = 'status-badge status-refraction';
                statusBadge.textContent = 'Refraction';
            }
            if (valEmergence) valEmergence.textContent = firstHit.angle_ref.toFixed(1) + '°';
            if (valDeviation) valDeviation.textContent = deviationAngle.toFixed(1) + '°';
            
            if (physicsExplanation) {
                physicsExplanation.innerHTML = `
                    The incident ray strikes the first surface at an angle of 
                    <strong>i₁ = ${Math.abs(i_deg).toFixed(1)}°</strong> relative to normal <span class="math-var">N₁</span>. 
                    Since glass is denser than air (<span class="math-sym">n</span> = ${n.toFixed(2)} &gt; 1.00), 
                    the ray refracts inside at 
                    <strong>r₁ = ${r1_deg.toFixed(1)}°</strong>, bending <em>towards</em> the normal. 
                    <br><br>
                    It propagates to the second surface, hitting at 
                    <strong>r₂ = ${firstHit.angle_inc.toFixed(1)}°</strong>. Since this is 
                    <strong>less than</strong> the critical angle 
                    <span class="math-sym">θ<sub>c</sub></span> = ${t_critical.toFixed(1)}°, the ray refracts out 
                    into the air. 
                    It bends <em>away</em> from normal <span class="math-var">N₂</span> at an emergence angle of 
                    <strong>i₂ = ${firstHit.angle_ref.toFixed(1)}°</strong>.
                    The total deviation of the ray is 
                    <strong>δ = ${deviationAngle.toFixed(1)}°</strong>.
                `;
            }
        } else {
            if (statusBadge) {
                statusBadge.className = 'status-badge status-tir';
                statusBadge.textContent = 'Total Internal Reflection';
            }
            if (valEmergence) valEmergence.textContent = 'N/A (TIR)';
            if (valDeviation) valDeviation.textContent = 'N/A';
            
            if (physicsExplanation) {
                physicsExplanation.innerHTML = `
                    The incident ray refracts at the first surface (<strong>r₁ = ${r1_deg.toFixed(1)}°</strong>) 
                    and travels to the second surface, hitting at 
                    <strong>r₂ = ${firstHit.angle_inc.toFixed(1)}°</strong>. 
                    <br><br>
                    Since <strong>r₂</strong> is <strong>greater than</strong> the critical angle 
                    <span class="math-sym">θ<sub>c</sub></span> = ${t_critical.toFixed(1)}°, the light <strong>cannot refract</strong> out. 
                    Instead, <strong>Total Internal Reflection (TIR)</strong> occurs at the surface. 
                    The ray reflects back inside the prism at an equal reflection angle of 
                    <strong>${firstHit.angle_inc.toFixed(1)}°</strong>.
                `;
            }
        }
    } else {
        if (statusBadge) {
            statusBadge.className = 'status-badge status-missing';
            statusBadge.textContent = 'Grazing / Missing';
        }
        if (valIncidence2) valIncidence2.textContent = 'N/A';
        if (valEmergence) valEmergence.textContent = 'N/A';
        if (valDeviation) valDeviation.textContent = 'N/A';
        
        if (physicsExplanation) {
            physicsExplanation.innerHTML = `
                The ray enters the first surface, but is propagating parallel to or outside the prism boundary. 
                Adjust the sliders to trace a complete path.
            `;
        }
    }
}

// Update variables from sliders
function updateSliders() {
    if (prismAngleSlider) {
        A_deg = parseFloat(prismAngleSlider.value) || 60;
        if (prismAngleVal) prismAngleVal.textContent = A_deg + '°';
    }
    if (refractiveIndexSlider) {
        n = parseFloat(refractiveIndexSlider.value) || 1.50;
        if (refractiveIndexVal) refractiveIndexVal.textContent = n.toFixed(2);
    }
    if (incidentAngleSlider) {
        i_deg = parseFloat(incidentAngleSlider.value) || 0;
        if (incidentAngleVal) incidentAngleVal.textContent = i_deg.toFixed(1) + '°';
    }
}

// Input event listeners (safely bound)
if (prismAngleSlider) prismAngleSlider.addEventListener('input', updateSliders);
if (refractiveIndexSlider) refractiveIndexSlider.addEventListener('input', updateSliders);
if (incidentAngleSlider) incidentAngleSlider.addEventListener('input', updateSliders);

if (showNormalsCheckbox) {
    showNormalsCheckbox.addEventListener('change', () => {
        showNormals = showNormalsCheckbox.checked;
    });
}
if (showExtensionsCheckbox) {
    showExtensionsCheckbox.addEventListener('change', () => {
        showExtensions = showExtensionsCheckbox.checked;
    });
}
if (showLabelsCheckbox) {
    showLabelsCheckbox.addEventListener('change', () => {
        showLabels = showLabelsCheckbox.checked;
    });
}

// Color picker buttons
colorButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        colorButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        rayColor = btn.getAttribute('data-color');
        rayGlow = btn.getAttribute('data-glow');
        
        document.documentElement.style.setProperty('--accent-color', rayColor);
        document.documentElement.style.setProperty('--accent-glow', rayGlow);
        const lowOpacityGlow = rayGlow.replace('0.6', '0.035');
        document.documentElement.style.setProperty('--bg-radial', lowOpacityGlow);
    });
});

// Mouse dragging physics interface on Canvas
function getMousePos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: (e.clientX - rect.left) * (canvas.width / rect.width),
        y: (e.clientY - rect.top) * (canvas.height / rect.height)
    };
}

canvas.addEventListener('mousedown', (e) => {
    const mouse = getMousePos(e);
    const vertices = getPrismVertices();
    const P1 = vertices[0];
    const P3 = vertices[1];
    const P2 = vertices[2];
    const E = {
        x: P2.x + f_entry * (P1.x - P2.x),
        y: P2.y + f_entry * (P1.y - P2.y)
    };
    
    const distApex = Math.hypot(mouse.x - P1.x, mouse.y - P1.y);
    if (distApex < clickRadius) {
        isDraggingApex = true;
        canvas.style.cursor = 'ns-resize';
        return;
    }
    
    const distEntry = Math.hypot(mouse.x - E.x, mouse.y - E.y);
    if (distEntry < clickRadius) {
        isDraggingEntry = true;
        canvas.style.cursor = 'grabbing';
        return;
    }
});

canvas.addEventListener('mousemove', (e) => {
    const mouse = getMousePos(e);
    const vertices = getPrismVertices();
    const P1 = vertices[0];
    const P3 = vertices[1];
    const P2 = vertices[2];
    
    const E = {
        x: P2.x + f_entry * (P1.x - P2.x),
        y: P2.y + f_entry * (P1.y - P2.y)
    };
    
    if (!isDraggingApex && !isDraggingEntry) {
        const distApex = Math.hypot(mouse.x - P1.x, mouse.y - P1.y);
        const distEntry = Math.hypot(mouse.x - E.x, mouse.y - E.y);
        
        if (distApex < clickRadius) {
            canvas.style.cursor = 'ns-resize';
        } else if (distEntry < clickRadius) {
            canvas.style.cursor = 'grab';
        } else {
            canvas.style.cursor = 'crosshair';
        }
    }
    
    if (isDraggingApex) {
        const y_c = canvas.height / 2;
        const L = 240;
        const H = 1.5 * (y_c - mouse.y);
        
        const minCos = Math.cos(120 * Math.PI / 360);
        const maxCos = Math.cos(10 * Math.PI / 360);
        const cosHalfA = Math.max(minCos, Math.min(maxCos, H / L));
        
        const newA = 2 * Math.acos(cosHalfA) * 180 / Math.PI;
        A_deg = Math.round(newA);
        
        if (prismAngleSlider) prismAngleSlider.value = A_deg;
        if (prismAngleVal) prismAngleVal.textContent = A_deg + '°';
    }
    
    if (isDraggingEntry) {
        const vx = P1.x - P2.x;
        const vy = P1.y - P2.y;
        const lenSq = vx * vx + vy * vy;
        
        if (lenSq > 0) {
            const u = ((mouse.x - P2.x) * vx + (mouse.y - P2.y) * vy) / lenSq;
            f_entry = Math.max(0.08, Math.min(0.92, u));
        }
    }
});

function stopDragging() {
    isDraggingApex = false;
    isDraggingEntry = false;
    canvas.style.cursor = 'crosshair';
}
window.addEventListener('mouseup', stopDragging);

// Resize Canvas using a ResizeObserver (the gold standard for layout sync)
if (window.ResizeObserver) {
    const resizeObserver = new ResizeObserver(entries => {
        for (let entry of entries) {
            // Update canvas dimensions to match actual CSS footprint
            canvas.width = entry.contentRect.width || 800;
            canvas.height = entry.contentRect.height || 500;
            draw();
        }
    });
    resizeObserver.observe(canvas.parentElement);
} else {
    // Fallback if ResizeObserver is not supported (older browsers)
    function resizeCanvas() {
        const rect = canvas.parentElement.getBoundingClientRect();
        canvas.width = rect.width || 800;
        canvas.height = rect.height || 500;
        draw();
    }
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('load', resizeCanvas);
    resizeCanvas();
}

// Animation tick loop
function tick() {
    draw();
    requestAnimationFrame(tick);
}

// Init simulation
if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', () => {
        updateSliders();
        tick(); // Start animated loop
    });
} else {
    updateSliders();
    tick(); // Start animated loop
}
