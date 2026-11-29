import {COMMAND_ACTIONS,COMPASS} from './dist/commands.js';

export function createSessionConfig(model='gpt-realtime-2.1-mini'){
  return {
    type:'realtime',model,output_modalities:['text'],
    instructions:`You are the voice controller for Jurassic Whisperer, a dinosaur survival game. Listen to the player's spoken command and immediately call control_dinosaur. Do not narrate, speak, explain, or invent commands. Execute only what the player requests, once per request. Ignore background chatter and non-game requests.
Menu commands: start game/play/enter the city means start_game; watch/replay the story/origin means watch_story; show objectives/mission means show_objectives; help/show controls/field guide means show_guide; go back/close menu means close_menu; disable voice/stop listening means disable_voice. Start_game begins from the title only and never restarts an active run. The client enforces which commands are available. Never interpret narration or background audio as a player request.
The voice joystick supports eight directions. Combine both axes in a single move: "forward right" = northeast, "back left" = southwest. "Creep" alone selects precision speed; "creep left" means move west with pace creep.
"Bite" or "attack" means one attack. Only an explicit request like "keep biting" or "keep attacking" means start_biting; call it once and the game handles repeats. "Stop biting" or "stop attacking" means stop_biting, leaving movement alone. Bare "stop" cancels movement and continuous biting.
Movement is relative to the screen: up/forward=north, down/back=south, right=east, left=west. Send one move call for a direction, adding pace only when requested ("run left" = move west with pace sprint; "walk forward" = move north with pace walk). Movement duration is set by the player; never send a delayed stop. Stop/stay/halt stops movement. Sprint/run faster and walk/slow down on their own change pace without changing direction. Dodge/dash/evade performs a short evasive dash. Attack/bite/smash/destroy means attack. Eat/feed/raid/steal food/rescue/free a dinosaur means interact with the nearby target. Roar means roar. Evolve/upgrade means evolve. Pause and resume are distinct actions. Saying a dinosaur name alone or asking to switch/play as it means switch: blue/raptor=raptor, triceratops=trike, tyrannosaurus/T rex=rex. 'Rescue triceratops' means interact, NOT switch. Never call functions again merely because a previous function result arrived. Only actual new player commands should cause new actions. Use only tool calls; no conversational text.`,
    // Short commands need less trailing silence; keep the leading audio so
    // clipped consonants don't turn "stop" into an unrecognized command.
    audio:{input:{turn_detection:{type:'server_vad',threshold:.5,prefix_padding_ms:300,silence_duration_ms:220,create_response:true,interrupt_response:true}}},
    tools:[{
      type:'function',name:'control_dinosaur',description:'Perform one player-requested dinosaur game action.',
      parameters:{type:'object',properties:{
        action:{type:'string',enum:COMMAND_ACTIONS},
        direction:{type:'string',enum:Object.keys(COMPASS),description:'Required only for move; diagonals use a single compass heading.'},
        pace:{type:'string',enum:['walk','sprint','creep'],description:'Optional on move only. Omit to keep the current pace.'},
        species:{type:'string',enum:['raptor','trike','rex'],description:'Required only for switch.'},
      },required:['action'],additionalProperties:false},
    }],tool_choice:'auto',
  };
}

export function isVoiceOffer(sdp) {
  return sdp.startsWith('v=0') && sdp.includes('m=audio');
}

export async function exchangeRealtimeOffer({apiKey, model, sdp, fetchImpl = fetch, signal}) {
  try {
    const form = new FormData();
    form.set('sdp', sdp);
    form.set('session', JSON.stringify(createSessionConfig(model)));
    const timeout = AbortSignal.timeout(20_000);
    const upstream = await fetchImpl('https://api.openai.com/v1/realtime/calls', {
      method: 'POST',
      headers: {Authorization: 'Bearer ' + apiKey},
      body: form,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!upstream.ok) {
      await upstream.body?.cancel();
      const errors = {
        401: 'The OpenAI API key was rejected.',
        403: 'This OpenAI project does not have access to the requested model.',
        429: 'OpenAI usage or rate limit reached. Check project billing and limits.',
      };
      return {
        status: 502,
        body: {
          error: errors[upstream.status] || 'OpenAI could not start the voice session. Check the model and project configuration.',
          code: 'upstream_' + upstream.status,
        },
      };
    }
    const answer = await upstream.text();
    return answer.startsWith('v=0')
      ? {status: 200, body: answer}
      : {status: 502, body: {error: 'OpenAI returned an invalid voice connection answer.'}};
  } catch {
    return {status: 502, body: {error: 'Could not connect to OpenAI. Check the connection and try again.'}};
  }
}
