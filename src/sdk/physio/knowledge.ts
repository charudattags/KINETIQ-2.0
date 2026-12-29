import type { FaultCode } from '../types';

export interface FaultKnowledge {
  code: FaultCode;
  area: string;
  headline: string;
  biomechanics: string;
  risk: string;
  drills: string[];
  postOp: string;
  keywords: string[];
}

export const FAULT_KNOWLEDGE: Record<FaultCode, FaultKnowledge> = {
  SHALLOW_DEPTH: {
    code: 'SHALLOW_DEPTH',
    area: 'Knee / hip',
    headline: 'Depth is limited before the target range',
    biomechanics:
      'Shallow depth usually comes from one of three restraints: calf and ankle dorsiflexion stiffness, a hip joint that cannot flex past the current range, or a confidence strategy where the nervous system stops the descent early. Quadriceps and gluteal strength in the deep range also matter: if the bottom position has never been loaded, the body will not go there.',
    risk:
      'Repeated partial range squats under-prepare the patellofemoral joint and the gluteals for real-world loading, and they can slow return of full knee flexion after surgery or immobilisation.',
    drills: [
      'Box squat to a target height, lowering the box 2–3 cm per week.',
      'Heel-elevated (5–10°) goblet squat to free ankle range.',
      'Tempo 3-1-1 squat: three seconds down, one second pause, one second up.',
    ],
    postOp:
      'Respect the surgical flexion cap, usually 90° after meniscus repair for the first weeks, and per your surgeon after TKR. Use a chair, slide both feet, and stop at the first firm end-feel rather than pain.',
    keywords: ['shallow', 'depth', 'not deep', 'low enough', 'depth squat', 'deep squat', 'cant go deep'],
  },
  TORSO_COLLAPSE: {
    code: 'TORSO_COLLAPSE',
    area: 'Thoracic spine / hip',
    headline: 'The trunk falls forward as the hips descend',
    biomechanics:
      'A forward trunk is often a compensation for restricted ankle dorsiflexion or hip flexion: the body borrows range from the spine. It can also reflect quadriceps dominance, a tired trunk, or an unaddressed thoracic kyphosis. The trunk angle is measured against vertical from the hip anchor to the shoulder midpoint.',
    risk:
      'Extra forward lean raises compressive and shear load through the lumbar spine and increases patellar tendon and patellofemoral stress. With a healed surgical knee it also shifts load onto the passive structures instead of the quadriceps.',
    drills: [
      'Goblet or front-loaded squat with a "proud chest" cue.',
      'Wall-facing squat to teach vertical shin control.',
      'Ankle dorsiflexion mobilisation and soleus stretch before the set.',
    ],
    postOp:
      'Keep the trunk close to vertical and use a counterweight at the chest. A chair-supported sit-to-stand is the safer regression in early rehab.',
    keywords: ['lean', 'leaning', 'forward', 'chest', 'torso', 'back straight', 'trunk'],
  },
  KNEE_VALGUS: {
    code: 'KNEE_VALGUS',
    area: 'Knee / hip',
    headline: 'The knee drifts inward off the hip-ankle line',
    biomechanics:
      'Dynamic valgus is a control problem more than a strength problem: the gluteus medius and the deep hip external rotators fail to hold the femur out as the knee bends. Foot pronation, a narrow stance, and a fatigued trunk all amplify it. We measure it as inward knee travel relative to the hip-ankle line, scaled to hip width.',
    risk:
      'Valgus increases strain on the ACL, the medial collateral ligament and the patellofemoral joint, and it is one of the most modifiable risk factors for knee pain during squats and landings.',
    drills: [
      'Banded squat with a loop above the knees and an "spread the floor" cue.',
      'Lateral band walks, 2 sets of 12 steps each way.',
      'Single-leg sit-to-stand with the knee tracked over the second toe.',
    ],
    postOp:
      'Reduce depth and add a light band for feedback. Avoid pushing into valgus to "test" the graft; keep the tibia centred over the foot.',
    keywords: ['valgus', 'knee cave', 'knees cave', 'cave in', 'caving', 'knees in', 'inward', 'collapse knee', 'knock knee'],
  },
  ASYMMETRIC_SHIFT: {
    code: 'ASYMMETRIC_SHIFT',
    area: 'Pelvis / hip',
    headline: 'Weight shifts onto one leg through the rep',
    biomechanics:
      'A hip height difference during a bilateral squat usually reflects hip abductor asymmetry, a range-of-motion difference between ankles, or subconscious protection of the more painful side. The pelvis drops toward the weaker or stiffer side.',
    risk:
      'Chronic shifting loads one knee and hip more than the other, which can irritate the SI joint, the hip abductors and the patellofemoral joint on the loaded side.',
    drills: [
      'Split-stance isometric hold on the weaker leg, 3 × 20 seconds.',
      'Slow weight-shift drill in standing, 10 shifts each direction.',
      'Single-leg balance with a mirror or wall reference.',
    ],
    postOp:
      'Use a bathroom scale under each foot to keep 50/50 loading in the first weeks, and shorten the range before adding load.',
    keywords: ['shift', 'weight', 'one leg', 'asymmetry', 'uneven', 'hip drop', 'leaning to one side'],
  },
  SHOULDER_SHRUG: {
    code: 'SHOULDER_SHRUG',
    area: 'Shoulder girdle',
    headline: 'The shoulder elevates toward the ear during the raise',
    biomechanics:
      'Normal abduction needs the scapula to upwardly rotate as the arm lifts. When serratus anterior and lower trapezius control is poor, the upper trapezius dominates and the shoulder girdle rides up toward the ear. We track the shoulder-to-ear distance relative to shoulder width.',
    risk:
      'Elevation narrows the subacromial space and loads the AC joint and the supraspinatus tendon, which is exactly the pattern that provokes impingement-type pain.',
    drills: [
      'Scapular wall slides, 2 × 10 slow reps.',
      'Serratus punch in supine with light load.',
      'Banded lateral raise with a "long neck" cue, thumb up.',
    ],
    postOp:
      'Stay inside the pain-free arc your surgeon set, often below 90° for the first six weeks after cuff repair, and keep the shoulder relaxed.',
    keywords: ['shrug', 'shrugging', 'shoulder up', 'neck', 'trap', 'shoulder raise'],
  },
  EXCESSIVE_ELBOW_BEND: {
    code: 'EXCESSIVE_ELBOW_BEND',
    area: 'Elbow / shoulder',
    headline: 'The elbow bends instead of keeping a long lever',
    biomechanics:
      'Bending the elbow shortens the lever arm, making the raise feel easier and shifting work to the biceps and brachialis. It often appears when the deltoid cannot manage the load at end range, or when the weight is simply too heavy.',
    risk:
      'Repeated biceps compensation can irritate the long head of biceps and the elbow flexor tendons, and it reduces the shoulder abduction stimulus you are trying to train.',
    drills: [
      'Light dumbbell raise with an explicit straight-arm cue.',
      'Isometric hold at 90° abduction for 10–20 seconds.',
      'Reduce load by 30–40% and rebuild the arc with tempo.',
    ],
    postOp:
      'Keep the elbow relaxed but long; if the shoulder cannot hold the arm straight, lower the load rather than shortening the lever.',
    keywords: ['elbow', 'bend', 'bending', 'arm straight', 'elbow bend'],
  },
  ASYMMETRIC_RAISE: {
    code: 'ASYMMETRIC_RAISE',
    area: 'Shoulder girdle',
    headline: 'One arm trails the other through the arc',
    biomechanics:
      'A side-to-side difference in abduction usually reflects unilateral weakness, pain inhibition, or a guarded surgical shoulder. The nervous system limits the affected side to stay under the irritation threshold.',
    risk:
      'The stronger side progressively does more work, which reinforces the asymmetry and can overload the dominant shoulder.',
    drills: [
      'Single-arm lateral raise with the weaker side leading.',
      'Isometric abduction hold at 60° on the weaker side.',
      'Mirror feedback at slow tempo, 2 × 8 per side.',
    ],
    postOp:
      'Let the surgical side set the range and bring the other side to match it, never the reverse.',
    keywords: ['asymmetric', 'one arm', 'uneven arms', 'one side', 'arm difference'],
  },
  INCOMPLETE_ROM: {
    code: 'INCOMPLETE_ROM',
    area: 'Shoulder / knee',
    headline: 'The repetition stops short of the target range',
    biomechanics:
      'Limited range can come from capsular stiffness, effusion, pain inhibition or simple under-dosing of end-range work. After surgery it is often the capsule and the fear of end-range load rather than muscle weakness.',
    risk:
      'Persistent range loss changes joint mechanics and gait, and after knee or shoulder surgery it is a leading contributor to arthrofibrosis and compensation.',
    drills: [
      'Low-load, long-duration end-range stretch, 3 × 45 seconds.',
      'Active-assisted range with a towel or stick.',
      'Use the target-rep counter and add one degree of range per session.',
    ],
    postOp:
      'Range work should be pain-free and prescribed. Report any firm block, warmth or new swelling before pushing further.',
    keywords: ['range', 'rom', 'not high enough', 'stiff', 'short', 'incomplete range'],
  },
  INCOMPLETE_EXTENSION: {
    code: 'INCOMPLETE_EXTENSION',
    area: 'Knee',
    headline: 'Terminal knee extension is not reached',
    biomechanics:
      'The last 10–15° of extension depend on the quadriceps overcoming the joint capsule and any effusion. After knee surgery, swelling physically blocks full extension, and quadriceps inhibition (arthrogenic muscle inhibition) reduces the force available at end range.',
    risk:
      'A knee that cannot fully extend alters gait, increases quadriceps work, and can progress to a fixed flexion contracture if it is not addressed early.',
    drills: [
      'Quad sets with a towel roll under the knee, 10 × 10-second holds.',
      'Heel prop with a light weight over the thigh for 5–10 minutes.',
      'Terminal knee extension with a band, slow and pain-free.',
    ],
    postOp:
      'This is the highest-priority range after knee surgery. Prop the heel, let gravity assist, and follow your surgeon\'s protocol for weight and timing.',
    keywords: ['extension', 'straight', 'not straight', 'terminal', 'knee straighten', 'lag'],
  },
  TOO_FAST_ECCENTRIC: {
    code: 'TOO_FAST_ECCENTRIC',
    area: 'Knee / tendon',
    headline: 'The lowering phase is faster than the tissue can tolerate',
    biomechanics:
      'The eccentric phase is where the muscle-tendon unit stores and absorbs energy. Rushing it shifts load onto passive structures and reduces the time under tension that drives tendon adaptation.',
    risk:
      'Fast eccentrics during early rehab increase soreness, swelling and tendon irritation, and they limit the strength gains the set was meant to produce.',
    drills: [
      'Metronome tempo 3-1-3, counting out loud.',
      'Eccentric-only lowering with the unaffected leg assisting the lift.',
      'Reduce load until a full three-second lower is possible.',
    ],
    postOp:
      'Slow tempo is non-negotiable early after surgery. Stop the set if the knee feels hot or the lowering quality degrades.',
    keywords: ['fast', 'speed', 'tempo', 'too quick', 'eccentric', 'lowering'],
  },
  HIP_COMPENSATION: {
    code: 'HIP_COMPENSATION',
    area: 'Hip / knee',
    headline: 'The hip substitutes for the knee',
    biomechanics:
      'When the quadriceps cannot finish extension, the hip flexors and trunk take over: the thigh lifts off the seat or the pelvis rotates. It is a classic substitution after knee surgery and with quadriceps inhibition.',
    risk:
      'The knee never reaches the range it needs, and the extra hip flexor work can cause anterior hip or groin irritation.',
    drills: [
      'Seat belt or hand cue to keep the thigh down.',
      'Towel under the thigh as feedback while extending.',
      'Shorten the arc and prioritise a clean end-range squeeze.',
    ],
    postOp:
      'Keep the thigh supported and reduce the range until the quadriceps can finish the movement alone.',
    keywords: ['hip', 'compensation', 'thigh', 'lifting', 'hip flexor'],
  },
  KNEE_OVER_TOES: {
    code: 'KNEE_OVER_TOES',
    area: 'Knee / ankle',
    headline: 'The front knee travels beyond the toes',
    biomechanics:
      'In a lunge, the front knee passing far beyond the toes usually means the hips did not travel back, often because ankle dorsiflexion is limited or the movement is being led by the knee instead of the hip.',
    risk:
      'This increases patellar tendon and patellofemoral load and can irritate the Achilles if the ankle is stiff.',
    drills: [
      'Sit-back lunge with hands on the hips, sending the hips back first.',
      'Heel-elevated split squat to restore ankle range.',
      'Wall ankle dorsiflexion drill, 2 × 10 per side.',
    ],
    postOp:
      'Shorten the lunge and keep the shin closer to vertical until the knee tolerates more anterior load.',
    keywords: ['over toes', 'knee past', 'lunge', 'front knee'],
  },
  KNEE_ASYMMETRY: {
    code: 'KNEE_ASYMMETRY',
    area: 'Knee',
    headline: 'The two knees bend by different amounts',
    biomechanics:
      'A left/right knee angle difference during a bilateral squat points to unilateral weakness, range loss, or protective unloading of one side. It is common after injury or surgery on a single knee.',
    risk:
      'The stronger side accumulates volume, which can overload it while the weaker side fails to regain capacity.',
    drills: [
      'Single-leg sit-to-stand on the weaker side.',
      'Split squat with even weight distribution.',
      'Mirror feedback with a slow tempo to restore symmetry.',
    ],
    postOp:
      'Match the surgical side first; use a mirror and keep the load light until the angles are within ten degrees.',
    keywords: ['asymmetry knee', 'one knee', 'uneven knees', 'different knees'],
  },
};

export interface Topic {
  id: string;
  title: string;
  summary: string;
  points: string[];
  drills: string[];
  caution: string;
  keywords: string[];
}

export const TOPICS: Topic[] = [
  {
    id: 'acl',
    title: 'ACL reconstruction rehab',
    summary:
      'ACL rehab is a months-long progression from protected range and quadriceps activation to running, plyometrics and change of direction. The graft is weakest in the first 6–12 weeks while it remodels, so range and swelling control come before strength.',
    points: [
      'Weeks 0–2: reduce swelling, restore extension, activate the quadriceps.',
      'Weeks 3–6: closed-chain strengthening, full extension, normal gait.',
      'Weeks 6–12: progressive loading, single-leg work, no uncontrolled pivoting.',
      'Month 3+: running and hop testing only when strength symmetry is above 90%.',
    ],
    drills: [
      'Quad sets and straight-leg raises early.',
      'Heel slides for flexion, heel prop for extension.',
      'Banded terminal knee extension once cleared.',
    ],
    caution:
      'Any giving-way, new effusion, or a painful pop needs review before progressing. Return-to-sport decisions belong to your surgeon and physiotherapist.',
    keywords: ['acl', 'cruciate', 'graft', 'acl surgery', 'acl rehab'],
  },
  {
    id: 'meniscus',
    title: 'Meniscus injury and repair',
    summary:
      'Meniscus rehab depends on whether the tear was repaired or trimmed. Repairs protect the repair with limited flexion and no deep squatting for several weeks; trimmed menisci progress loading as swelling allows.',
    points: [
      'Repair: protected range, often a 90° flexion cap for 4–6 weeks.',
      'Avoid deep squatting and twisting under load in the early phase.',
      'Strengthen quadriceps and hip abductors to offload the compartment.',
      'Monitor swelling as the main guide to load tolerance.',
    ],
    drills: [
      'Isometric quadriceps sets.',
      'Short-arc leg press once cleared.',
      'Hip abductor work in side-lying.',
    ],
    caution:
      'Locking, catching or a hot swollen knee after activity needs clinical review before you push range.',
    keywords: ['meniscus', 'cartilage', 'meniscal', 'knee lock', 'locking'],
  },
  {
    id: 'tkr',
    title: 'Total knee replacement (TKR) recovery',
    summary:
      'After a total knee replacement the priorities are extension, flexion, swelling control and quadriceps re-activation. Most protocols aim for full extension and 90–120° of flexion in the first six weeks, then build strength.',
    points: [
      'Extension first: a knee that will not straighten limits everything.',
      'Flexion gains respond to frequent short sessions, not one long push.',
      'Swelling is the throttle: elevate and ice after each session.',
      'Strength returns slowly; expect 6–12 months for full capacity.',
    ],
    drills: [
      'Heel prop for extension, 5–10 minutes several times a day.',
      'Seated knee extension with a slow eccentric.',
      'Sit-to-stand from a high chair with even weight.',
    ],
    caution:
      'Report calf swelling, chest pain or shortness of breath urgently. These can be signs of a clot. Follow your surgeon\'s flexion and weight-bearing limits.',
    keywords: ['tkr', 'knee replacement', 'total knee', 'prosthesis', 'implant', 'knee surgery'],
  },
  {
    id: 'patellofemoral',
    title: 'Patellofemoral pain',
    summary:
      'Anterior knee pain around the kneecap is usually a load-management and hip-control problem rather than a structural one. Pain with sitting, stairs and squats is common, but the joint is generally safe to load within a tolerable range.',
    points: [
      'Reduce depth and load to a level that keeps pain ≤ 3/10 during and the next day.',
      'Build gluteus medius and quadriceps capacity.',
      'Improve ankle dorsiflexion so the knee does not have to compensate.',
      'Pain does not equal damage; gradual exposure is the treatment.',
    ],
    drills: [
      'Wall sit or supported mini-squat, 2–3 × 20–30 seconds at a comfortable depth.',
      'Step-down with knee tracking over the second toe.',
      'Hip abductor side plank clamshells.',
    ],
    caution:
      'Sharp pain, giving-way, or a rapid increase in swelling is not typical patellofemoral pain and should be assessed.',
    keywords: ['patella', 'kneecap', 'anterior knee', 'front of knee', 'knee pain squat'],
  },
  {
    id: 'rotatorCuff',
    title: 'Rotator cuff tendinopathy and repair',
    summary:
      'Cuff-related shoulder pain responds to progressive loading of the cuff and scapular muscles. After a repair, range and load are protected for the first 6–12 weeks depending on tear size.',
    points: [
      'Painful arc between 60° and 120° is common in tendinopathy.',
      'Isometrics can reduce pain temporarily before loading.',
      'Scapular upward rotation must be trained alongside the cuff.',
      'Repair protocols limit active range early; follow your surgeon.',
    ],
    drills: [
      'Isometric external rotation at the side, 5 × 30 seconds.',
      'Side-lying external rotation with light load.',
      'Scapular wall slides and serratus punches.',
    ],
    caution:
      'New weakness after a fall, night pain that is worsening, or a painful pop should be reviewed.',
    keywords: ['rotator cuff', 'cuff', 'supraspinatus', 'shoulder pain', 'shoulder surgery'],
  },
  {
    id: 'impingement',
    title: 'Shoulder impingement pattern',
    summary:
      'What is called impingement is usually a combination of scapular control, cuff capacity and load. Raising the arm with a shrugged shoulder narrows the subacromial space, so the fix is coordination plus strength.',
    points: [
      'Keep the shoulder depressed and the neck long during raises.',
      'Work below and above the painful arc to build tolerance.',
      'Train serratus anterior and lower trapezius.',
      'Avoid heavy overhead work while symptoms are high.',
    ],
    drills: [
      'Banded lateral raise with a thumb-up grip.',
      'Wall slides with a light band.',
      'Prone Y-T raises for lower trapezius.',
    ],
    caution:
      'Persistent night pain or true weakness needs a clinical assessment to rule out a full-thickness tear.',
    keywords: ['impingement', 'subacromial', 'overhead', 'shoulder raise pain'],
  },
  {
    id: 'lumbar',
    title: 'Lumbar spine loading',
    summary:
      'The lumbar spine tolerates load well when it is prepared gradually. Forward trunk lean during squats increases shear and compression, which is why an upright trunk matters when the back is sensitive.',
    points: [
      'Brace before descending rather than at the bottom.',
      'Keep the load close to the body.',
      'Train hip hinge separately from the squat.',
      'Avoid combining flexion, rotation and heavy load.',
    ],
    drills: [
      'Hip hinge with a dowel for spinal awareness.',
      'Dead bug for trunk control.',
      'Goblet squat with a vertical trunk.',
    ],
    caution:
      'Leg pain with numbness, weakness, or bladder or bowel changes needs urgent medical review.',
    keywords: ['back', 'lumbar', 'spine', 'lower back', 'back pain'],
  },
  {
    id: 'hipMobility',
    title: 'Hip mobility',
    summary:
      'Hip flexion range determines how deep a squat can go without the spine or knees compensating. Stiff hips often present as a forward trunk lean or an early stop in depth.',
    points: [
      'Hip flexion range is commonly limited by deep hip capsule stiffness.',
      'Gluteal strength supports the end range you gain.',
      'Warm up with movement before static stretching.',
    ],
    drills: [
      'Half-kneeling hip flexor stretch, 3 × 30 seconds.',
      'Deep squat hold with support, 3 × 20 seconds.',
      'Hip airplane or 90/90 transitions.',
    ],
    caution: 'Sharp groin pain or pinching at end range should be assessed rather than stretched through.',
    keywords: ['hip', 'hip mobility', 'hip flexor', 'hip range', 'groin'],
  },
  {
    id: 'ankle',
    title: 'Ankle dorsiflexion',
    summary:
      'Roughly 10 cm of knee-to-wall dorsiflexion is needed for a deep squat with an upright trunk. Limited ankle range is one of the most common hidden causes of forward lean and knee valgus.',
    points: [
      'Test knee-to-wall range on both sides each week.',
      'Calf and soleus need both straight-knee and bent-knee stretching.',
      'A small heel lift is a legitimate short-term fix while range improves.',
    ],
    drills: [
      'Knee-to-wall mobilisation, 3 × 12 per side.',
      'Bent-knee soleus stretch, 3 × 30 seconds.',
      'Heel-elevated squat for temporary range.',
    ],
    caution: 'A history of ankle fracture or a hard end-feel should be cleared before aggressive mobilisation.',
    keywords: ['ankle', 'dorsiflexion', 'calf', 'heel', 'stiff ankle'],
  },
  {
    id: 'tendon',
    title: 'Tendon loading principles',
    summary:
      'Tendons adapt to progressive load, not rest. Isometrics can settle pain, heavy slow resistance builds capacity, and energy-storage work comes last. Pain during loading should be tolerable and settle within 24 hours.',
    points: [
      'Isometrics: 30–45 second holds at 70% effort.',
      'Heavy slow resistance: 3–4 seconds per phase, 3 sets.',
      'Progress load before speed.',
      'A 24-hour symptom flare is information, not failure.',
    ],
    drills: [
      'Isometric hold for the affected tendon before training.',
      'Slow eccentric or heavy slow resistance twice a week.',
      'Monitor next-morning stiffness as the dosing guide.',
    ],
    caution: 'A sudden pop with weakness is not a tendon loading problem. Get it assessed.',
    keywords: ['tendon', 'tendinopathy', 'tendinitis', 'achilles', 'patellar tendon'],
  },
  {
    id: 'soreness',
    title: 'Soreness versus pain',
    summary:
      'Muscle soreness is diffuse, appears 12–48 hours after unaccustomed work, and eases with gentle movement. Pain that is sharp, local, or comes with swelling or giving-way is different and should change the plan.',
    points: [
      'Mild soreness is safe to move through.',
      'Sharp or joint-line pain means reduce load and range.',
      'Track next-day symptoms rather than the peak during the set.',
      'Sleep and stress change how much load you tolerate.',
    ],
    drills: ['Gentle range of motion on sore days.', 'Reduce volume by 30–50% for a week if symptoms escalate.'],
    caution: 'Stop and seek medical advice for sharp pain, a hot swollen joint, numbness, or a joint that gives way.',
    keywords: ['sore', 'soreness', 'doms', 'pain', 'hurt', 'swelling', 'ache'],
  },
  {
    id: 'dosing',
    title: 'How many reps and sets',
    summary:
      'For everyday fitness and rehab, quality beats volume. Start with two or three rounds of six to ten slow, controlled reps at a pace where you could still do two or three more, and stop while your form is still clean.',
    points: [
      'Start gentle: 2–3 rounds of 6–10 slow, controlled reps.',
      'Stop the set when form starts to fade, not when you are exhausted.',
      'Range: several short sessions per day beat one long stretch.',
      'Progress one thing at a time: a little more range, one more rep, or a slower tempo.',
    ],
    drills: ['Keep a session log and change one thing weekly.', 'Use the target set counter in the live studio.'],
    caution: 'Stop a set when control breaks down; the last good rep is the training stimulus.',
    keywords: ['how many', 'reps', 'sets', 'volume', 'dose', 'program', 'programme'],
  },
  {
    id: 'warmup',
    title: 'Warm-up for a session',
    summary:
      'Five to eight minutes of easy movement raises tissue temperature and gives you a read on today\'s symptoms. It is not the place for fatigue.',
    points: [
      'Two minutes of easy whole-body movement.',
      'Joint-specific range work for the target area.',
      'Two relaxed build-up reps of the exercise.',
    ],
    drills: ['Bike or brisk walk for three minutes.', 'Ankle and hip range drills.', 'One easy set of the exercise.'],
    caution: 'A warm-up should reduce stiffness; if it increases pain, stop and reassess.',
    keywords: ['warm up', 'warmup', 'prepare', 'before exercise'],
  },
];

export const RED_FLAG_PATTERNS = [
  'sharp pain',
  'severe pain',
  'swelling',
  'swollen',
  'pop',
  'popped',
  'numbness',
  'numb',
  'tingling',
  'giving way',
  'gives way',
  'gave way',
  'can\'t bear weight',
  'cannot bear weight',
  'stitches',
  'wound',
  'infection',
  'fever',
  'chest pain',
  'shortness of breath',
  'calf pain',
  'can\'t feel',
  'lock',
  'locked knee',
  'unstable',
];

export const RED_FLAG_ANSWER = `I'm going to stop the exercise guidance here.

What you described can be a sign that needs a person, not an app. **Stop the exercise**, keep the limb supported, and contact your surgeon, physiotherapist or urgent care today. If you have chest pain, shortness of breath, a hot swollen calf, a fever, or a joint that gives way or cannot bear weight, seek urgent medical care now.

I am an exercise-support tool, not a clinician, and I cannot assess an injury. Once you have been cleared, I can help you plan the return to loading.`;

export const DISCLAIMER =
  'Exercise-support tool, not a replacement for a physiotherapist, especially after surgery. Stop if you feel pain.';
