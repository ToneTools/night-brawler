# Design: Night Brawler

- **Stack:** one HTML canvas page (`app/index.html`) and one script (`app/game.js`). No build step, served on port 8081 under `/app/`.
- **States:** title, character select, play, game over, win.
- **Entities:** player (male or female variant), enemies (grunt, punk, boss), items (apple, bat, knife, pipe).
- **Stage:** a scrolling street. The camera locks at each enemy wave until the wave is cleared. Single opponents also wander in between waves.
- **Combat:** a 60 Hz fixed update loop with hitboxes based on position, depth and height. Weapons change damage and reach.
- **Score:** incremented by one when an enemy dies.
- **Audio:** sound effects and raw 90s boom bap music generated with the Web Audio API (chopped stabs, sub bass, hard drums, crackle, saturation). No audio files.
