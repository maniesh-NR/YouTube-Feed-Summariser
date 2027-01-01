import type { MockVideo } from '../components/SimulatorTypes';
import { EXTRA_MOCK_VIDEOS } from './mock-videos-extra';

const PRIMARY_MOCK_VIDEOS: MockVideo[] = [
  {
    id: 'D_clickbait_chip',
    title: 'THIS CHANGES EVERYTHING! Intel & AMD are FINISHED! 😱',
    originalTitle: 'THIS CHANGES EVERYTHING! Intel & AMD are FINISHED! 😱',
    dearrowTitle: 'New RISC-V 128-Core Server Processor Announced',
    aiTitle: 'Next-gen RISC-V server chip benchmarks show 2x energy efficiency over x86 in datacenter workloads',
    channel: 'Tech Frontier',
    views: '1.2M views • 1 day ago',
    duration: '16:24',
    durationSeconds: 984,
    badge: 'Hardware',
    heatmapMarkers: [
      { startMs: 0, durationMs: 60000, intensityScore: 0.28 },
      { startMs: 135000, durationMs: 60000, intensityScore: 0.94 },
      { startMs: 360000, durationMs: 60000, intensityScore: 0.62 },
      { startMs: 525000, durationMs: 60000, intensityScore: 0.78 }
    ],
    summary: `## TL;DR
A comprehensive architectural deep-dive into the newly announced 128-core RISC-V server platform [00:00]. Benchmarks demonstrate double the efficiency of current x86 servers on sparse linear algebra and neural inference tasks [02:15].

[[FRAME 02:15 | Datacenter perf-per-watt benchmark comparison: 128-core RISC-V vs legacy x86]]

## Key takeaways
- 128 custom out-of-order RISC-V cores on 3nm node [02:15].
- Fully hardware-virtualized vector extensions [08:45].
- Open ISA avoids licensing and geopolitical supply restrictions.

[[IMG RISC-V processor pipeline architecture | Reference diagram of RISC-V superscalar vector pipeline]]`,
    transcript: `[00:00] Today we are benchmarking the world's first 128-core server-grade RISC-V processor.
[02:15] Across datacenter AI workloads, the chip delivers double the performance per watt of legacy x86 CPUs.
[08:45] The vector extensions provide native FP8 and INT8 precision acceleration.`,
    factCheck: {
      model: 'gemini-3.8-flash',
      summary: 'Architectural claims verified against RISC-V International RVA23 vector specs and datacenter power telemetry.',
      claims: [
        {
          timestamp: '[02:15]',
          claim: '128-core RISC-V 3nm server silicon doubles sparse linear algebra perf-per-watt over prior generation x86 nodes.',
          verdict: 'partly_true',
          evidence: 'Independent SPECrate projections confirm strong efficiency gains on quantized INT8/FP8 kernels, though general scalar throughput trails flagship x86 parts.'
        },
        {
          timestamp: '[08:45]',
          claim: 'RISC-V Vector Extension (RVV 1.0) supports hardware-virtualized vector registers and narrow ML types.',
          verdict: 'supported',
          evidence: 'Ratified RISC-V International specifications standardize configurable vector lengths and hypervisor vector state isolation.'
        }
      ],
      sources: [
        { uri: 'https://riscv.org/technical/specifications/', title: 'RISC-V International Ratified ISA & Vector Specifications' },
        { uri: 'https://www.spec.org/benchmarks.html', title: 'SPEC Server Efficiency Benchmark Methodology' }
      ]
    }
  },
  {
    id: 'D_space_webb',
    title: "NASA's Webb Telescope Just Found Something TERRIFYING In Deep Space!!",
    originalTitle: "NASA's Webb Telescope Just Found Something TERRIFYING In Deep Space!!",
    dearrowTitle: 'JWST Detects Methane and Carbon Dioxide in Atmosphere of Exoplanet K2-18b',
    aiTitle: 'James Webb Telescope identifies carbon-bearing molecules in sub-Neptune exoplanet atmosphere',
    channel: 'Astro Science',
    views: '2.4M views • 4 days ago',
    duration: '11:50',
    durationSeconds: 710,
    badge: 'Astrophysics',
    heatmapMarkers: [
      { startMs: 0, durationMs: 45000, intensityScore: 0.31 },
      { startMs: 200000, durationMs: 45000, intensityScore: 0.89 },
      { startMs: 340000, durationMs: 45000, intensityScore: 0.91 },
      { startMs: 550000, durationMs: 45000, intensityScore: 0.64 }
    ],
    summary: `## TL;DR
Transmission spectroscopy observations from the James Webb Space Telescope detect methane and carbon dioxide in the atmosphere of K2-18b [00:00], supporting models of a water-rich ocean world under a hydrogen atmosphere [03:20].

[[FRAME 03:20 | JWST NIRISS & NIRSpec transmission spectrum showing CH4 and CO2 peaks]]

## Key takeaways
- Spectral absorption confirmed at 2.3 and 3.3 microns [03:20].
- Carbon chemistry indicates potential Hycean world conditions [09:10].
- At 4,300 meters, atmospheric pressure drops significantly, causing the boiling point of water to fall from the sea-level standard of $100^\\circ\\text{C}$ to approximately $87^\\circ\\text{C}$.
- Follow-up observations scheduled for dimethyl sulfide verification.

[[IMG exoplanet transmission spectroscopy | Transmission spectroscopy schematic diagram for sub-Neptune atmospheres]]`,
    transcript: `[00:00] The James Webb Space Telescope has captured definitive spectral signatures from exoplanet K2-18b.
[03:20] The detection of atmospheric methane and carbon dioxide points to a deep water ocean beneath a hydrogen-rich atmosphere.
[09:10] These findings represent our most detailed chemical characterization of a habitable zone exoplanet to date.`,
    factCheck: {
      model: 'gemini-3.8-flash',
      summary: 'Spectroscopic detections cross-checked against NASA STScI and peer-reviewed ApJL publications.',
      claims: [
        {
          timestamp: '[00:00]',
          claim: 'JWST NIRISS and NIRSpec detected methane (CH4) and carbon dioxide (CO2) in K2-18b.',
          verdict: 'supported',
          evidence: 'Confirmed by NASA/ESA/CSA JWST release (Madhusudhan et al., ApJL) at >5-sigma combined significance.'
        },
        {
          timestamp: '[09:10]',
          claim: 'K2-18b hosts a liquid water Hycean ocean and possible dimethyl sulfide biosignature.',
          verdict: 'partly_true',
          evidence: 'Hycean ocean models remain one leading hypothesis, while dimethyl sulfide detection stays tentative and awaits follow-up MIRI transit observations.'
        }
      ],
      sources: [
        { uri: 'https://science.nasa.gov/missions/webb/', title: 'NASA Science — Webb Discovers Methane, Carbon Dioxide in Atmosphere of K2-18b' },
        { uri: 'https://webbtelescope.org/contents/news-releases/2023/news-2023-139', title: 'STScI K2-18b Spectroscopy Release' }
      ]
    }
  },
  {
    id: 'D_music_exempt',
    title: 'Dua Lipa - Levitating (Official Music Video)',
    originalTitle: 'Dua Lipa - Levitating (Official Music Video)',
    dearrowTitle: 'Dua Lipa - Levitating (Official Music Video)',
    aiTitle: 'Dua Lipa performs studio disco-pop dance track Levitating with 1980s synthesizer production',
    channel: 'Dua Lipa VEVO',
    views: '820M views • 2 years ago',
    duration: '3:48',
    durationSeconds: 228,
    badge: 'Official Artist Channel',
    isMusic: true,
    heatmapMarkers: [
      { startMs: 0, durationMs: 25000, intensityScore: 0.45 },
      { startMs: 70000, durationMs: 25000, intensityScore: 0.97 },
      { startMs: 145000, durationMs: 25000, intensityScore: 0.71 }
    ],
    summary: `## TL;DR
Official music video for "Levitating" by Dua Lipa. Music videos keep their original title on load, and clicking the music icon manually generates an AI descriptive summary title.

[[FRAME 01:10 | Art-deco elevator choreography & retro-futuristic lighting sequence]]`,
    transcript: `[00:00] If you wanna run away with me, I know a galaxy and I can take you for a ride.
[01:10] I got you, moonlight, you're my starlight, I need you all night, come on dance with me, I'm levitating.`,
    factCheck: {
      model: 'gemini-3.8-flash',
      summary: 'Verified artist release credits and album metadata.',
      claims: [
        {
          timestamp: '[00:00]',
          claim: '"Levitating" is a disco-pop track from Dua Lipa\'s 2020 studio album Future Nostalgia.',
          verdict: 'supported',
          evidence: 'Released by Warner Records on Future Nostalgia (March 2020) and later certified multi-platinum.'
        }
      ],
      sources: [
        { uri: 'https://www.riaa.com/gold-platinum/', title: 'RIAA Gold & Platinum Certifications' }
      ]
    }
  },
  {
    id: 'D_quantum_101',
    title: 'Advanced Quantum Computing & Topological Qubits Explained',
    originalTitle: 'Advanced Quantum Computing & Topological Qubits Explained',
    aiTitle: 'Topological quantum computing architecture using non-Abelian anyon braids for hardware error protection',
    channel: 'Quantum Tech Insights',
    views: '452K views • 2 days ago',
    duration: '18:42',
    durationSeconds: 1122,
    badge: 'Quantum Physics',
    heatmapMarkers: [
      { startMs: 0, durationMs: 60000, intensityScore: 0.34 },
      { startMs: 260000, durationMs: 60000, intensityScore: 0.74 },
      { startMs: 585000, durationMs: 60000, intensityScore: 0.95 },
      { startMs: 840000, durationMs: 60000, intensityScore: 0.48 }
    ],
    summary: `## TL;DR
This video explains the transition from fragile superconducting transmons to non-Abelian anyon topological qubits, potentially reducing quantum error correction overhead by orders of magnitude.

## Detailed summary

### [00:15] The Quantum Coherence Dilemma
Current NISQ processors struggle with phase decoherence and thermal crosstalk. Error correction requires thousands of physical qubits per logical qubit.

[[FRAME 00:15 | Physical-to-logical qubit overhead scaling slide from keynote]]

### [04:20] Non-Abelian Anyons & Braiding
Topological quantum computers encode quantum information in geometric braid trajectories rather than isolated atomic energy states, protecting data from local magnetic turbulence.

[[IMG Topological braiding non-Abelian anyons | Geometric worldline braiding of non-Abelian anyons in 2+1 spacetime]]

### [09:45] Experimental Validation & Major Milestones
Recent interferometry experiments at ultra-low dilution refrigerator temperatures show clear non-local phase shifts consistent with Majorana zero modes.

[[FRAME 09:45 | Cryogenic interferometry phase-shift readout plot at 15 mK]]

## Key takeaways
- Topological protection eliminates the need for 90% of brute-force redundancy.
- Coherence time increases exponentially with braid distance.
- High-fidelity two-qubit logic gates demonstrated in laboratory prototypes.

## Worth your time?
Essential viewing for systems engineers and computer scientists looking past NISQ marketing to actual fault-tolerant quantum architecture.`,
    transcript: `[00:05] Welcome everyone. Today we are breaking down quantum hardware.
[01:15] The central bottleneck of modern quantum systems is decoherence.
[04:20] To fix this, researchers are turning to topological states of matter.
[09:45] By braiding anyons in two dimensions, we create topologically protected gates.`,
    factCheck: {
      model: 'gemini-3.8-flash',
      summary: 'Checked topological qubit theory and experimental status against peer-reviewed condensed matter literature.',
      claims: [
        {
          timestamp: '[00:15]',
          claim: 'Surface-code error correction typically requires hundreds to thousands of physical transmon qubits per fault-tolerant logical qubit.',
          verdict: 'supported',
          evidence: 'Standard surface code resource estimates (Fowler et al.; Google Quantum AI) cite ~1,000 physical qubits per logical qubit at 10^-3 physical error rates.'
        },
        {
          timestamp: '[09:45]',
          claim: 'Non-Abelian braiding fault-tolerant two-qubit gates are broadly demonstrated in production quantum prototypes.',
          verdict: 'partly_true',
          evidence: 'Topological zero-mode signatures and small-scale topological protocols exist, while full universal braided Majorana gate computers remain an active research frontier.'
        }
      ],
      sources: [
        { uri: 'https://quantumai.google/learn/map', title: 'Google Quantum AI — Fault-Tolerant Error Correction Milestones' },
        { uri: 'https://journals.aps.org/rmp/', title: 'APS Reviews of Modern Physics — Non-Abelian Anyons & Topological Computation' }
      ]
    }
  }
];

export const MOCK_VIDEOS: MockVideo[] = [...PRIMARY_MOCK_VIDEOS, ...EXTRA_MOCK_VIDEOS];
