# Contributing

This skill improves the way it was built: from real failures.

## Most valuable contribution: a defect report with frames
If you produced a video with this skill and something shipped broken, open
an issue with:
- the still/frame that shows the defect,
- which gate should have caught it (brief, stills, segment, audit),
- the rule that would have prevented it.

A frame beats a paragraph.

## Also welcome
- Asset-library modules (rigs, water, camera rails, grounding helpers)
  with a still proving they work.
- Style-router entries for formats not covered, with key rules and known
  pitfalls learned the hard way.
- Translations of the README (PT-BR exists; others welcome).
- Ports of the gates to other renderers (Remotion, Blender, etc.).

## Ground rules
- Rules must come from observed failures or measured costs, not taste.
  Say what broke and what it cost.
- Keep the skill stack-light: gates and mechanisms over tool lock-in.
- No invented numbers. If a figure is in a doc, it was measured.
