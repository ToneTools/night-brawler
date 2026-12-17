# Design: Night Brawler

## Overview

Night Brawler is a side-scrolling street brawler. It is one HTML canvas page (`app/index.html`) and one script (`app/game.js`). There is no build step. It is served on port 8081 under `/app/`.

- **Stage:** a scrolling street. The camera locks at each enemy wave until the wave is cleared. Single opponents also wander in between waves.
- **Score:** incremented by one when an enemy dies.
- **Audio:** sound effects and raw 90s boom bap music generated with the Web Audio API (chopped stabs, sub bass, hard drums, crackle, saturation). No audio files.

## Architecture

- A 60 Hz fixed update loop drives all game logic. Rendering to the canvas runs each animation frame.
- A simple state machine switches between: title, character select, play, game over, win.
- Combat uses hitboxes based on position, depth and height. Weapons change damage and reach.
- The stage controller owns the camera lock, wave spawning and wandering opponents.

## Components and Interfaces

- **Input:** reads keyboard state and exposes it to the player and menus.
- **Player:** male or female variant. Moves, attacks, picks up and uses items.
- **Enemies:** grunt, punk and boss. Each has simple chase and attack behavior.
- **Items:** apple (heals), bat, knife and pipe (weapons).
- **Stage:** scrolling street, wave definitions, camera lock.
- **Combat:** hitbox overlap tests and damage application.
- **Renderer:** draws the street, entities, HUD and score.
- **Audio:** Web Audio API sound effects and the boom bap music generator.

## Data Models

- **Entity:** position (x, y depth, z height), velocity, facing, health, state.
- **Weapon:** damage and reach values.
- **Wave:** camera lock position and the list of enemies to spawn.
- **Game state:** current state name, selected character, score, camera x, active wave index.

## Correctness Properties

### Property 1: Score counts kills
The score increases by exactly one for each enemy that dies.
**Validates: Requirements 4.1**

### Property 2: Camera lock holds until wave cleared
The camera stays locked until every enemy in the current wave is dead.
**Validates: Requirements 2.4, 3.1**

### Property 3: Game end conditions
Game over triggers when the player has no health and no lives left. Win triggers when the final wave, including the boss, is cleared.
**Validates: Requirements 2.3, 3.4**

### Property 4: Hits require overlap
A hit only registers when attacker and target overlap in position, depth and height.
**Validates: Requirements 3.2, 3.3**

## Error Handling

- Audio starts only after the first user input, to satisfy browser autoplay rules.
- Health is clamped to its valid range, and entities that die are removed from the update loop.

## Testing Strategy

- Tests are optional for this prototype.
- Verify manually in the browser at `/app/`: play through each state, a wave lock, each item, the boss, and the score count.
