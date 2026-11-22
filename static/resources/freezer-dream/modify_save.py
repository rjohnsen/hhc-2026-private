#!/usr/bin/env python3
"""Update combat statistics in an existing HHZ Tournament JSON checkpoint.

Decode the .hhz file with hhz_save_tool.py first. This tool deliberately
preserves the roster, win counters, match history and ownership fields.
"""
import argparse
import json
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('json_file', type=Path, help='Decoded Tournament checkpoint JSON')
    parser.add_argument('-o', '--output', type=Path, help='Output JSON (default: overwrite input)')
    parser.add_argument('--health', type=int, default=9999)
    parser.add_argument('--damage', type=int, default=9999)
    parser.add_argument('--energy', type=int, default=100)
    args = parser.parse_args()
    if min(args.health, args.damage, args.energy) <= 0:
        parser.error('health, damage and energy must all be positive')

    data = json.loads(args.json_file.read_text(encoding='utf-8'))
    if data.get('saved_game_mode') != 'pve':
        parser.error('Expected an existing Tournament (saved_game_mode=pve) checkpoint')
    fighter = data.get('player_character_id')
    if not isinstance(fighter, str) or not fighter:
        parser.error('Checkpoint is missing player_character_id')

    state_names = ['player_character_state']
    final = data.get('final_jack_player_start_state')
    if final is not None and final != {}:
        state_names.append('final_jack_player_start_state')
    elif data.get('final_jack_phase_active'):
        parser.error('Final Jack phase is active but final_jack_player_start_state is missing/empty')

    for name in state_names:
        state = data.get(name)
        if not isinstance(state, dict) or not state:
            parser.error(f'{name} is missing or empty')
        if 'id' in state and state['id'] != fighter:
            parser.error(f'{name}.id does not match player_character_id')
        state.update({
            'health': args.health,
            'max_health': args.health,
            'energy': args.energy,
            'base_melee_damage': args.damage,
            'base_ranged_damage': args.damage,
            'super_damage': args.damage,
        })

    dest = args.output or args.json_file
    dest.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'Updated {", ".join(state_names)} in {dest}')
    print(f'health={args.health}; energy={args.energy}; damage={args.damage}')
    print('Tournament progression and ownership data left unchanged.')


if __name__ == '__main__':
    main()
