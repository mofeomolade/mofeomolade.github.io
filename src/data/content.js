/*
 * Role titles, org names, dates and locations follow the resume.
 * The home page shows the 4 most recent roles and expands when more than 4 are listed.
 */
export const experience = [
  {
    role: 'Electrical Hardware Designer',
    org: 'UBC Formula Electric',
    dates: 'Sep 2026 – Present',
    location: 'Vancouver, BC',
  },
  {
    role: 'Electronics Engineering Intern',
    org: 'Fulcrum Air',
    dates: 'May 2026 – Aug 2026',
    location: 'Calgary, AB',
  },
  {
    role: 'Electrical Team Member',
    org: 'UBC Rover',
    dates: 'Sep 2025 – Aug 2026',
  },
  {
    role: 'EE Research Assistant',
    org: 'University of Calgary',
    dates: 'Jul 2023 – Aug 2023',
  },
];

export const tools = [
  { src: '/altium-logo.png', title: 'Altium' },
  {title: 'KiCad'},
  { src: '/LT.png', title: 'LTspice' },
  { icon: 'git', title: 'Git' },
];

export const languages = [
  { src: '/C.png', title: 'C/C++' },
  { title: 'Python'},
  { src: '/MATLAB.png', title: 'MATLAB' },
  { src: '/systemverilog.png', title: 'SystemVerilog', size: 64 },
  { src: '/riscv_logo.png', title: 'Assembly', size: 48 },
  { src: '/javalogo.png', title: 'Java', size: 44 },
];

/*
 * Home-page photo gallery. The first 4 show in the hero; clicking any opens a
 * full-screen viewer that steps through ALL of them. To add a photo: drop it in
 * public/ (compressed, ~1600px wide, .webp or .jpg) and add a line here.
 * Optional `pos` sets the thumbnail crop focus, e.g. '35% 60%' (x y).
 */
export const gallery = [
  { src: '/PCB_Bringup.jpg', alt: 'Soldering a PCB at the lab bench', caption: 'PCB bring-up', pos: '35% 60%' },
  //{ src: '/motor_controller_top.jpg', alt: 'Custom 4-channel actuator controller PCB', caption: 'Actuator controller PCB' },
  //{ src: '/motor_controller_testing1.jpg', alt: 'Actuator controller on the test bench', caption: 'Hardware testing' },
  { src: '/actuator_controller_testing2.jpg', alt: 'Actuator controller test setup', caption: 'Bench setup' },
  { src: '/Robot_Testing.jpg', alt: 'Testing electronics on a robot with a multimeter', caption: 'Robot testing', pos: '60% 50%' },
  { src: '/HUD-driver-view.jpg', alt: 'Car HUD speedometer on the dashboard', caption: 'Car HUD speedometer' },
  { src: '/mini-rover-prototype.jpg', alt: 'Mini rover powertrain prototype', caption: 'Rover powertrain prototype' },
];

/*
 * Project fields: `decisions` (optional) is the main story on a project page:
 *   { title, chose, why, tradeoff? }. `highlights` stay as the supporting technical detail.
 *
 * Gallery item: { src, caption, alt, type: 'photo' | 'light' | 'dark' }
 *  caption = the tag shown on the image (say exactly what it is)
 *  photo / dark = black backing, light = light-grey backing for diagrams drawn for white paper
 */
export const projects = [
  {
    id: 'actuator-controller',
    title: 'Spacer LineSpider Electronics',
    heading: 'Spacer LineSpider Electronics',
    desc: 'Multi-board electronics architecture for a teleoperated powerline robot: 4-channel actuator controller, power distribution, and communications breakout PCBAs',
    tech: ['Altium', 'Teensy 4.1', 'CAN', 'RS-485', 'C/C++'],
    model: {
      src: '/models/linespider.hbin',
      motion: 'linespider',
      offsetY: 0.16,
      // Saved linear actuator & PCB holograms (swap back anytime):
      // src: '/models/linear-actuator.hbin',
      // motion: 'actuator',
      // offsetY: 0.12,
      // src: '/models/actuator-controller.hbin',
      // motion: 'top-showcase',
      // offsetY: 0.14,
    },
    decisions: [
      {
        title: "Dev boards vs. bare MCU",
        chose: "Development board with my PCB as a shield around it.",
        why: "The deadline for a working MVP for the motor controller was tight. Using a dev board took away the work of routing the MCU and implementing CAN controller, ADC, etc. This allowed me to get a working prototype finished before the end of my internship term. ",
      },
      {
        title: "Motor Controller MCU",
        chose: "Teensy 4.1.",
        why: "Picked mostly based on pinout. I needed enough analog pins for current sensing on every half-bridge IC, enough PWM-capable pins to drive ENA pins, and enough general digital I/O. Teensy 4.1 provided a very flexible pinout with many PWM and analog pins as well as a fast processor.",
      },
      {
        title: "Thermal management",
        chose: "Large ground/power planes and GND stitching vias.",
        why: "Each actuator runs at 12 V 3 A, so the actuator board handles roughly 150 W continuous and thermal regulation mattered a lot. This was also incredibly important for the power distribution board. The robot is powered by two 6S LiPo batteries in parallel and breaks out to three 24V power rails power rails (actuators, communciations box, motor control box). Handling the current drawn from all three lines and the heat dissipation that comes with that was crucial.",
      },
    ],
    highlights: [
      ['4-Channel Actuator Controller', 'Owned the complete design lifecycle of an 8-layer 4-channel actuator controller PCB to drive 12V actuators at 3A continuous current each, implementing 8 IFX007T half-bridge ICs for direction control around a Teensy 4.1 with multi-channel PWM, Hall-effect decoding, and CAN telemetry.'],
      ['Power Distribution Board', 'Designed a power distribution PCBA integrating high-efficiency buck power modules with dedicated thermal copper pours and via stitching to deliver regulated voltage rails reliably across compute, communications, and actuation subsystems.'],
      ['Motor Control & Communication Breakouts', 'Designed central hub and motor control communications breakout boards consolidating flight controller, radio, camera, servo, and actuator harnesses, routing controlled-impedance differential CAN and RS-485 pairs with unbroken ground planes to isolate sensitive telemetry from inductive actuator lines.'],
      ['Power Safety', 'Integrated a bulk electrolytic capacitor alongside a voltage divider fed into an MCU falling-edge interrupt, securing a 5 ms hold-up time to commit actuator calibration data to EEPROM before brownout.'],
      ['Hardware Validation', 'Performed extensive hardware debugging to resolve buck converter faults on the actuator controller board, validating frequency responses using an oscilloscope to optimize passive component sizing and prevent underdamping. Also used oscilloscope to verify MAX33040E CAN bus transceiver signal integrity.'],
      ['Embedded Firmware', 'Developed test firmware to validate hardware performance, implementing automated homing sequences, directional state tracking, and interrupt-driven Hall sensor decoding for precise actuator positioning.'],
      ['PCB Layout', 'Applied DFM principles across all PCBAs, sizing thermal reliefs and component clearances for manual SMT assembly and utilizing large trace widths and polygon pours for continuous 3A current draw.'],
    ],
    links: [
      //['Planning Document', 'https://drive.google.com/file/d/1jCLkcDWhCb2FywIH_KdRXVgo_ij3EGPf/view?usp=sharing'],
      ['Hardware Testing Video', 'https://drive.google.com/file/d/1P2MT8msSyC1g94-nGxZtcIHLkslU5Jjq/view?usp=sharing'],
      //['Test Firmware', 'https://github.com/mofeomolade/Motor-Driver-Testing']
    ],
    gallery: [
      //{ src: '/motor_controller_top.jpg', caption: 'PCB top view', alt: 'Actuator Controller Top View', type: 'photo', cover: true },
      //{ src: '/motor_controller_bottom.jpg', caption: 'PCB bottom view', alt: 'Actuator Controller Bottom View', type: 'photo', cover: true },
      //{ src: '/updated-motor-driver-module-layout.png', caption: 'PCB layout', alt: 'Actuator Controller Layout', type: 'photo', wide: true },
      //{ src: '/motor-driver-module-schematic.png', alt: 'Actuator Controller Module Schematic', type: 'photo', wide: true },
      //{ src: '/motor-driver-h-bridge-schematic.png', alt: 'Actuator Controller H-Bridge Schematic', type: 'photo', cover: true },
      //{ src: '/motor_controller_testing1.jpg', caption: 'Hardware test setup 1', alt: 'Actuator Controller Testing Setup 1', type: 'photo', cover: true },
      {src: '/linespider.jpg', caption: 'Spacer LineSpider', alt: 'Spacer LineSpider', type: 'photo', cover: true },
      { src: '/actuator_controller_testing2.jpg', caption: 'Hardware test setup (PCB blurred for confidentiality)', alt: 'Actuator Controller Testing Setup', type: 'photo', cover: true },
    ],
  },
  {
    id: 'battery-pack-boards',
    title: 'Battery Management System',
    heading: 'Battery Management System',
    desc: 'BMS daughterboards for the 588V tractive battery pack of a Formula SAE Electric car',
    tech: ['Altium', 'LTspice', 'ADBMS',],
    cad: true,
    model: {
      src: '/models/battery-pack-boards.hbin',
      motion: 'top-showcase',
    },
    decisions: [
      {
        title: "Thermistor sensing path",
        chose: "Remove an op-amp voltage buffer in the thermistor sensing path.",
        why: "A thermistor open-wire check needs the ADBMS chip to source and sink current. In the previous architecture, a unity gain buffer prevented that. Removing the op-amps from each thermistor signal line allows the IC to properly detect if there is a break in the temperature sensing path. ",
      },
      {
        title: "Internal vs. external cell balancing",
        chose: "Move balancing from the ADBMS internal switches to discrete external MOSFETs.",
        why: "Using external switches improves thermal dissipation and passive balancing efficiency. This resolves the issue of blowing internal MOSFETs we faced with past revisions. This also lets us avoid the current limits for internal balancing. Maximum balancing current is only limited by the thermal dissipation capability of the board/housing.",
      },
      {
        title: "SMD vs. THT balancing resistors",
        chose: "Through hole axial resistors instead of 2512 SMD resistors",
        why: "Mitigating the temperature rise was crucial for two main reasons. Firstly, the material of the battery enclosure starts to melt at 150 °C. Assuming an ambient temperatire of 25 °C that gives 125 °C ceiling for temperature rise. The second, and more restrictive limitation, is the maximum temperature of the surrounding components. The MOSFET circuitry that makes up the balancing circuit contains components with maximum recommended operating temperatures in the range of 70 - 80 °C. This severely limits how hot the resistors can get, and as a byproduct limits the balancing current. Using SMD resistors exacerbates the problem as the junction and body of the resistor both directly heat up the PCB. Comparatively, a through hole axial resistor is slighly raised with the resistor body not directly contacting the surface of the PCB. This difference helps to protect the delicate components around the balancing resistors.",
        tradeoffs: "Using through hole resistors limits our ability to heatsink and potentially increase balancing current. With SMD resistors we could add an extra copper pour area and help dissipate the heat from the solder junction. Since through hole resistors mostly dissipate heat through their body, adding an extended solder mask to the pads would have a minimal impact on limiting temperature rise"
      },
    ],
    highlights: [
      ['Overview', 'Executed schematic and layout revisions for BMS daughterboard PCBAs across a 588V tractive accumulator, integrating the ADBMS6830B battery cell monitor IC to measure pack voltage, temperature, and balance cells.'],
      ['Cell Balancing', 'Transitioned cell balancing from internal ADBMS switching to discrete external MOSFETs, resolving thermal throttling faults and reducing pack equalization time by 10%.'],
      ['Thermal Calculations', 'Performed power and thermal dissipation calculations for copper heatsink sizing to keep PCB surface temperature rise below 90 °C and protect sensitive digital components.'],
      ['Simulations', 'Performed SPICE simulations to validate ADBMS open wire check behaviour and quantify P-channel MOSFET quiescent leakage currents within cell buffer circuitry.'],
      ['Bring-up & Testing', 'Led PCBA bring-up and hardware verification across new revisions, validating power rails, high-voltage isolation, and isoSPI communication integrity under varying accumulator loads.']
    ],
    links: [
      ['Planning Document', "https://drive.google.com/file/d/14X7MDwbFPMXmahca73Vlu6iIVlCnqPm_/view?usp=sharing"]
    ],
    gallery: [
      { src: '/module_3d_view.jpg', caption: 'Module 3D view', alt: 'Module 3D view', type: 'light', cover: true },
      { src: '/module_layout.jpg', caption: 'Module Layout', alt: 'Module Layout', type: 'light', cover: true },
      { src: '/module_block_diagram.png', caption: 'Block diagram', alt: 'Block Diagram', type: 'light', cover: true },
      { src: '/module_ADBMS_schematic.png', caption: 'ADBMS schematic', alt: 'ADBMS schematic', type: 'light', cover: true },
      { src: '/module_buffer_schematic.png', caption: 'Buffer circuit schematic', alt: 'Buffer circuit schematic', type: 'light', cover: true },
      { src: '/module_filter_schematic.png', caption: 'Filter circuit schematic', alt: 'Filter circuit schematic', type: 'light', cover: true },
      { src: '/module_power_schematic.png', caption: 'Linear regulator schematic', alt: 'Linear regulator schematic', type: 'light', cover: true },
      { src: '/thermistor_3d.png', caption: 'Thermistor 3D view', alt: 'Thermistor 3D view', type: 'light', cover: true },
      { src: '/thermistor_schematic.png', caption: 'Thermistor schematic', alt: 'Thermistor schematic', type: 'light', cover: true },
    ],
  },
  {
    id: 'buck-converter',
    title: '5V Buck Converter',
    heading: '5V Buck Converter',
    desc: 'Asynchronous buck converter stepping a 6S LiPo input down to 5V at 85% efficiency',
    repo: 'https://github.com/mofeomolade/6S-LiPo-Buck',
    tech: ['Altium', 'LTspice'],
    cad: true,
    model: {
      src: '/models/buck-converter.hbin',
      motion: 'top-showcase',
      offsetY: 0.14,
    },
    decisions: [
      {
        title: "Discrete components vs.  IC",
        chose: "Designed the power and control stages from scratch with discrete components",
        why: "I want to gain a deep understanding of power electronics fundamentals, so using a controller IC would rob me of key learning. Opting for discrete components allows me to learn how a buck converter works down to each individual component of the power and control stages.",
      },
      {
        title: "Switching frequency",
        chose: "100 kHz",
        why: "When selecting fsw, I had to keep in mind what other components it would affect and settled on 100 kHz as a good balance between competing interests. It most directly impacts inductor sizing, with lower frequency requiring higher inductance. Also, inductor behaviour is documented at specific frequencies in datasheets, with 100 kHz being very common, allowing me to make an informed decision when picking. Another aspect impacted by fsw is the control stage. Since I designed it from discrete analog components, I had to keep in mind frequency limits. I ended up selecting modern CMOS components with frequency limits well beyond 100 kHz, but initially I was considering using older jellybean components, which are often BJT based and have lower maximum frequencies.",
        tradeoff: "A lower switching frequency requires a larger inductor which takes up more space on the board. Increases board size and manufacturing cost."
      },
      {
        title: "Voltage mode vs. current mode",
        chose: "Voltage mode",
        why: "Voltage mode control uses a simple feedback loop compared to the nested feedback structure required for current mode control. Since I lack analog circuit and control theory background (as of the time of this project), I prefer the simpler option.",
      },
      {
        title: "Analog signal integrity",
        chose: "Physically isolated analog control stage from power stage",
        why: "The 100 kHz switching node can affect sensitive analog components, so I clustered these parts in the bottom right of the board away from the switching node. This physical distance helps to minimize the impact of high frequency switching on the control loop.",
      },
      {
        title: "Switching Node Loop Area",
        chose: "Tuned placement of inductor, MOSFET, and diode to minimize area",
        why: "Having a large loop are introduces parasitic inductance and capacitance which severly reduces efficiency and increasing EMI. Since keeping th eboard compact was a goal, I had to take a lot of time finding ways to creatively place the key components of the power stage. ",
      },
      {
        title: "2-layer vs. 4-layer PCB stackup",
        chose: "4-layer",
        why: "Signal integrity is crucial, so maintaining an unobstructed GND return path on an adjacent layer for every trace is important. Routing on 4 layers makes it significantly easier to achieve this, and the additional cost isn't a factor. Thermal regulation is also very important for a buck converter in continuous operation. With a 4-layer board, I was able to have two dedicated GND planes (layers 2 and 4). These large copper pours, paired with GND stitching, help with thermal dissipation.",
      },
    ],
    highlights: [
      ['Power Architecture', 'Designed an asynchronous buck converter PCBA stepping down an 18V–25.2V input to 5V at up to 500 mA with 85% peak efficiency, maintaining CCM down to a 100 mA minimum load.'],
      ['PWM Controller', 'Designed an analog voltage mode PWM controller at 100 kHz, driving an LM334 constant-current source into a TLC555 timer to generate a linear sawtooth ramp fed into an MCP6561 comparator.'],
      ['Compensator', 'Implemented an active Type III compensation network using an MCP6021 Op-amp to cancel the 2.06 kHz LC double pole, achieving a 57.41° phase margin and 18.31 dB gain margin at a 3.38 kHz crossover frequency.'],
      ['Transient Response', 'Engineered an RC soft-start circuit on the 2.5V reference to suppress output voltage overshoot and limit inrush current to 10 mA.'],
      ['PCB Layout', 'Routed a compact 4-layer PCB in Altium, isolating sensitive feedback and timing traces from the high di/dt switching node and integrating a dedicated ground plane to suppress switching noise.'],
      ['Testing', 'Validated power rail voltages with DMM and tested step-load transient response with oscilloscope.']
    ],
    links: [
      ['Planning Document', 'https://drive.google.com/file/d/1GUGJ41Ly34sU3f9lQwCAKZL2yV-m_Rey/view?usp=sharing'],
    ],
    gallery: [
      { src: '/buck_3d_view.jpg', caption: '3D view', alt: '3D view', type: 'light', cover: true },
      { src: '/buck_layout_rev3.jpg', caption: 'Layout', alt: 'Layout', type: 'light', cover: true },
      { src: '/buck_power_stage.png', caption: 'Power stage schematic', alt: 'Power stage', type: 'light', cover: true },
      { src: '/buck_control_stage.png', caption: 'Control stage schematic', alt: 'Control stage', type: 'light', cover: true},
      { src: '/bode_plots.png', caption: 'Compensator Bode plots', alt: 'Bode plots', type: 'light', cover: true },
      { src: '/buck_25V.png', caption: '25.2 V input soft-start', alt: '25.2 V input soft-start', type: 'dark', wide: true},
      //{ src: '/buck_20V.png', caption: '20 V soft-start', alt: '20 V closed loop sim', type: 'dark', wide: true},
      { src: '/buck_18V.png', caption: '18 V input soft-start', alt: '18 V input soft-start', type: 'dark', wide: true},
      { src: '/vramp.png', caption: '555 sawtooth wave', alt: '555 sawtooth wave', type: 'dark', wide: true},
      { src: '/vramp_fft.png', caption: 'Sawtooth wave FFT', alt: 'Sawtooth wave FFT', type: 'dark', wide: true},
    ],
  },
  {
    id: 'drivetrain',
    title: 'Autonomous Rover Electronics',
    heading: 'Autonomous Rover Electronics',
    desc: 'Initial electrical architecture, power budgeting, motor-control prototyping, and Nucleo-F446RE shield PCB design for a 6-wheel autonomous test rover',
    tech: ['STM32', 'Altium', 'C', 'UART', 'I2C'],
    model: {
      src: '/models/mini-rover.hbin',
      motion: 'rover',
      offsetY: 0.22,
    },
    decisions: [
      {
        title: "Power architecture & budgeting",
        chose: "Separate motor power rails from the compute and sensor rails.",
        why: "Before wiring anything up, I put together a power budget covering all 6 motors (normal and stall current), the Jetson, the Nucleo, LiDAR, cameras, GNSS, and IMU. I kept the high-current motor rails separate from the regulated 5V and 3.3V logic rails so motor startup spikes or voltage dips wouldn't reset the MCU or shut off the Jetson.",
        tradeoff: "Splitting the rails means adding extra DC-DC regulators and decoupling caps, which adds a bit more complexity and wiring compared to just running everything off one rail.",
      },
      {
        title: "Nucleo–Jetson integration & shield PCB",
        chose: "Run motor control on a Nucleo-F446RE over UART/USB with a custom shield PCB.",
        why: "Letting the Nucleo handle PWM and Hall-effect feedback while the Jetson runs the autonomy and perception software keeps the low-level motor control separate from everything else. During early bench testing, all the jumper wires were getting messy and unreliable, so I designed a shield PCB for the Nucleo-F446RE to combine the motor driver and Jetson connections on one board and keep the high-current motor traces away from the UART and USB lines.",
        tradeoff: "A shield around a dev board ends up taller than laying out a bare STM32 on the PCB, but it makes it way easier for the next person on the team to swap or debug the board without touching the core MCU circuitry.",
      },
      {
        title: "Sensor stack",
        chose: "Connect the LiDAR and cameras directly to the Jetson, and keep the simpler sensors and motor control on UART/I2C.",
        why: "The whole point of the test rover was to let the software team test autonomous navigation without needing the main competition rover. Sending heavy sensor data like LiDAR and cameras straight to the Jetson while leaving the IMU, GNSS, and motor commands on UART and I2C keeps the Nucleo from getting bogged down and makes the wiring easier to work on in chunks.",
        tradeoff: "Splitting things across two boards means we have to be careful about shared grounds and how the Jetson and STM32 talk to each other, so it takes a bit more setup early on.",
      },
      {
        title: "STM32 Nucleo vs. Arduino",
        chose: "An STM32 Nucleo board for prototyping.",
        why: "More GPIOs and a faster processor. I also wanted to get familiar with an industry-standard platform and the STM32 HAL library.",
      },
      {
        title: "Choosing the motor driver",
        chose: "L298N.",
        why: "Extensive documentation and community support around it, which made early bench testing and getting the initial motor control firmware working a lot faster.",
        tradeoff: "The BJT-based architecture is inefficient and heats up more under load. For early prototyping, the support was worth more to me than the efficiency, and the plan was for later revisions to switch to a MOSFET-based driver.",
      },
    ],
    highlights: [
      ['System & Power Architecture', 'Defined the foundational electrical and power architecture for UBC Rover’s autonomous test platform, creating a subsystem power budget covering 6-wheel motor loads, NVIDIA Jetson compute, STM32 control, and navigation sensors (LiDAR, cameras, GNSS, IMU) to guide rail sizing and protection.'],
      ['Nucleo-F446RE Shield PCB', 'Designed a custom Nucleo-F446RE shield PCB in Altium for future revisions to replace point-to-point prototype wiring, consolidating motor driver and Jetson interfaces while isolating high-current motor traces from UART and USB lines to improve signal integrity and mechanical reliability.'],
      ['Motor Driver Prototyping & Testing', 'Integrated and bench-tested the initial 6-wheel powertrain prototype around L298N full-bridge drivers and the Nucleo-F446RE, validating motor direction/speed response and evaluating thermal behavior under load to inform later team revisions.'],
      ['Initial Motor Control Firmware', 'Developed initial C firmware using STM32 HAL for UART command parsing, multi-channel PWM motor control, and Hall-effect feedback, establishing the base control layer carried forward by the team for full autonomous integration.'],
    ],
    gallery: [
      { src: '/minirover2.jpg', caption: 'Assembled mini rover (team build)', alt: 'Assembled 6-Wheel Mini Rover', type: 'photo', cover: true },
      { src: '/mini-rover-prototype.jpg', caption: 'Initial powertrain bench prototype', alt: 'Mini Rover Prototype', type: 'photo', fill: true },
      { src: '/mini-rover-block-diagram.png', caption: 'System block diagram', alt: 'Mini Rover Block Diagram', type: 'light', cover: true},
    ],
  },
  /*
  {
    id: 'pid-robot',
    title: 'Self-Balancing Robot',
    heading: 'Self-Balancing Robot',
    desc: '2-wheel self-balancing robot on with custom IMU drivers and PID control firmware',
    tech: ['ESP32', 'C/C++', 'I2C'],
    model: {
      src: '/models/pid-robot.hbin',
      motion: 'turntable',
      offsetY: 0.14,
    },
    decisions: [
      {
        title: "ESP32 vs. Arduino Nano",
        chose: "ESP32",
        why: "A faster clock and a 32-bit processor give a faster PID loop, which makes the robot more responsive.",
      },
    ],
    repo: 'https://github.com/mofeomolade/PID-Self-Balancing-Robot',
    highlights: [
      ['Driver Development', 'Developed a standalone device driver for the MPU-6050 from scratch, writing directly to I2C registers to configure power states, set gyroscope and accelerometer ranges, and parse 14-byte data bursts.'],
      ['Sensor Fusion', 'Implemented 1 kHz non-blocking data acquisition and applied a complementary filter to fuse accelerometer and gyroscope readings, achieving low-latency angle estimation while reducing gyroscope angular drift by 85%.'],
      ['Control Systems', 'Programmed a custom closed-loop PID controller from first principles without third-party frameworks, incorporating anti-windup clamping, derivative filtering, and deadband compensation.'],
      ['Embedded Programming', 'Programmed deterministic PWM generation using ESP32-C3 hardware timers to drive L298N dual H-bridges, converting raw PID outputs into directional motor commands.'],
    ],
    gallery: [
      { src: '/PID_Robot_Standing.jpg', caption: 'Assembled robot standing', alt: 'PID Robot Standing', type: 'photo', fill: true},
      { src: '/PID_Robot_Schematic.png', caption: 'Circuit schematic', alt: 'PID Robot Schematic', type: 'light', cover: true },
    ],
  },
  */
  /*
  {
    id: 'electric-longboard',
    title: 'Electric Longboard',
    heading: 'Wirelessly Controlled Electric Longboard',
    desc: 'Working with a friend to convert an old longboard into an electric longboard with a handheld wireless controller.',
    status: 'In progress',
    repo: 'https://github.com/mofeomolade/Electric-Longboard',
    tech: ['Altium', 'ESP32', 'C/C++', 'CAN', 'ESP-NOW'],
    decisions: [
    ],
    highlights: [
      ['System Overview', 'Handheld remote is used to set speed with a thumbwheel and change modes with a button. PWM commands are sent wirelessly to the VCU, which interfaces with Flipsky ESCs to drive a belt drive powertrain.'],
      ['Power Architecture', 'Remote is powered off a rechargeable 1S LiPo battery. Nominal 3.7V is stepped down to 3.3V to power MCU and sensors. 6S LiPo battery powers the VCU and ESCs. 22V is stepped down to 5V/3.3V to power MCU, CAN transceiver, and other peripherals.']
    ],
    links: [
      ['Planning Document', 'https://drive.google.com/file/d/1Zfo0hmTp-1enxdhDhP6BgpCELr7UtV50/view?usp=sharing']
    ],
    gallery: [
    ],
  },
  */
  /*
  {
    id: 'hud',
    title: 'HUD Speedometer',
    heading: 'HUD Speedometer',
    desc: 'Heads-up display speedometer built from an Arduino Nano, GPS module, and OLED.',
    tech: ['Arduino', 'GNSS', 'C/C++', 'SPI'],
    repo: 'https://github.com/mofeomolade/Arduino-Speedometer-HUD',
    highlights: [
      ['Embedded Programming', 'Developed a low-latency speedometer using an Arduino Nano, GY-NEO6MV2 module, and SPI OLED display.'],
      ['Data Processing', 'Wrote firmware to parse NMEA data streams to compute velocity within 5% of the factory speedometer.'],
      ['Electronics Integration', "Safely integrated with the vehicle's 14V input using a USB-C to DIN converter to supply the Arduino Vin."],
    ],
    links: [
      ['Demonstration Video', 'https://drive.google.com/file/d/1bXU-WOvz6mYj_RZd-T5iZxPks0LKFZjZ/view?usp=sharing'],
    ],
    gallery: [
      { src: '/hud-breadboard.jpg', caption: 'Breadboard prototype', alt: 'Breadboard Prototype', type: 'photo', cover: true },
      { src: '/HUD-driver-view.jpg', caption: 'HUD in driver view', alt: 'Driver View Dashboard', type: 'photo', cover:true }
      // { src: '/HUD-Schematic.png', alt: 'HUD Schematic', type: 'photo', wide: true },
    ],
  },
  {
    id: 'imu-tracker',
    title: 'IMU Pitch, Roll & Yaw Calculator',
    heading: 'IMU Pitch, Roll & Yaw Calculator',
    desc: 'Firmware that fuses MPU-6050 IMU data to calculate orientation.',
    tech: ['ESP32', 'C/C++', 'I2C', 'Python'],
    repo: 'https://github.com/mofeomolade/IMU-Orientation-Tracker',
    highlights: [
      ['Firmware Development', 'Developed firmware for ESP32 to parse MPU-6050 IMU accelerometer and gyroscope registers via I2C.'],
      ['Signal Processing', 'Applied a sensor fusion Euler complementary filter and deadband filter to account for angular integration drift.'],
      ['Mathematical Modeling', 'Applied trigonometry to accelerometer vectors and fused with gyroscope readings to calculate pitch and roll.'],
      ['Visualization', 'Streamed telemetry over UART to a Python graphical interface to render 3D flight attitude and orientation.'],

    ],
    links: [
      ['Demonstration Video', 'https://drive.google.com/file/d/1bCM1_0JE25q_tLVzCbwgkk_Z00zFMDHI/view?usp=sharing'],
    ],
    gallery: [{ src: '/IMU_breadboard.jpg', caption: 'Breadboard prototype', alt: 'ESP32 + IMU on breadboard', type: 'photo', fill: true}],
  },
  */
];

export const getProject = (id) => projects.find((p) => p.id === id);
