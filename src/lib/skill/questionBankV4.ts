import type { AssessmentItem, Subskill } from './model.ts';
import { QUESTION_BANK_V3 } from './questionBankV3.ts';

/**
 * A cue and one question about a visible outcome. Keep the order within
 * each skill aligned with the four court illustrations and anchors.
 * Changing the response scale must never reinterpret a saved V3 answer.
 */
type Prompt = [cue: string, question: string];
const prompts: Record<Subskill, [Prompt, Prompt, Prompt, Prompt]> = {
  serve: [
    ['Start a point with your usual serve.', 'How many serves land legally in the diagonal box, past the kitchen line?'],
    ['Aim for the deepest third of the service box.', 'How many legal serves reach that back third?'],
    ['The receiver stands to one side. Aim for the open half of the box.', 'How many legal serves land in the half you picked?'],
    ['It’s game point. Aim for the same deep target as usual.', 'How many legal serves land in the back third of the box?'],
  ],
  return: [
    ['You receive a routine serve. Let it bounce first.', 'How many returns land in the other team’s court?'],
    ['You receive a medium-speed serve and aim deep.', 'How many returns land in the back third of the court?'],
    ['A spinning serve changes speed or direction after it bounces.', 'How many times do you adjust and land the return in bounds?'],
    ['At a close score, a fast serve comes to your backhand.', 'How many backhand returns land in the back third of the court?'],
  ],
  forehand: [
    ['A routine ball bounces on your forehand side near the baseline.', 'How many forehands land in bounds?'],
    ['In one rally you get three playable forehands near the baseline at a steady pace.', 'In how many rallies do all three forehands land in bounds?'],
    ['You’re balanced near the baseline and see a gap diagonally across the court.', 'How many forehands land in that gap?'],
    ['On a big point, a deep ball pushes you back.', 'How many forehands land in the back third of the other court?'],
  ],
  backhand: [
    ['A routine ball bounces on your backhand side near the baseline.', 'How many backhands land in bounds?'],
    ['In one rally you get three playable backhands near the baseline at a steady pace.', 'In how many rallies do all three backhands land in bounds?'],
    ['You’re balanced for a backhand after the bounce. There’s open space diagonally across the court.', 'How many backhands land in that space?'],
    ['On a big point, a deep ball comes to your backhand.', 'How many backhands land in the back third of the other court?'],
  ],
  drive: [
    ['A comfortable ball bounces waist-high near the baseline. You hit it firmly.', 'How many drives land in bounds?'],
    ['You hit a firm shot at opponents waiting at the kitchen line.', 'How many drives reach them below the top of the net?'],
    ['A short, high return gives you time to aim between your opponents.', 'How many third-shot drives go through that gap?'],
    ['They block your third-shot drive short. You try a soft fifth shot.', 'How many of those fifth shots land softly in the kitchen?'],
  ],
  third_shot_drop: [
    ['Their return bounces near your baseline. You try a soft third shot.', 'How many drops land in the other team’s kitchen?'],
    ['You hit a soft third shot toward opponents at the kitchen line.', 'How many drops dip below net height before your opponents can hit them?'],
    ['Their return is deep and low. You’re balanced, but a hard drive would be risky.', 'How often do you choose a soft drop here?'],
    ['On a big point, a deep return comes to your backhand.', 'How many backhand drops dip below net height before your opponents can hit them?'],
  ],
  dinking: [
    ['In one rally you get three short, soft shots that bounce in your kitchen.', 'In how many rallies do all three replies bounce in their kitchen?'],
    ['You’re balanced at the kitchen line and receive a routine dink.', 'How many of your soft replies dip below net height before reaching your opponents?'],
    ['A diagonal dink pulls you wide. You play a soft reply.', 'How often do you move back toward your ready spot before the next hit?'],
    ['On a close point you get three playable backhand dinks in one rally.', 'In how many rallies do all three replies dip below net height at the opponent’s paddle?'],
  ],
  dink_strategy: [
    ['You get a low dink. Both opponents are ready at the kitchen line.', 'How often do you choose a soft reply instead of forcing an attack?'],
    ['You get a low dink, then a high ball you can reach comfortably.', 'How often do you wait for the high ball before attacking?'],
    ['After a wide dink, an opponent moves back to the middle.', 'How many dinks land in the space they just left?'],
    ['On a big point, every dink stays too low for a comfortable attack.', 'How often do you stay patient and keep playing soft replies?'],
  ],
  speedups: [
    ['You’re balanced at the kitchen line and get a high ball you can attack.', 'How many of your faster shots stay in bounds?'],
    ['You speed up the ball and the opponent is about to hit back.', 'How often are you balanced with your paddle in front by their hit?'],
    ['You can attack a ball into a gap beside an opponent’s paddle.', 'How many fast shots go through the gap you picked?'],
    ['On a big point, the opponent hits your fast attack right back.', 'How many of your next shots stay in bounds?'],
  ],
  counters: [
    ['At the kitchen line, a medium-speed attack comes at your body.', 'How many blocks land in bounds?'],
    ['An opponent suddenly hits a fast shot at your body from the kitchen line.', 'How many times do you use a short swing to keep the ball in play?'],
    ['A fast, high shot is headed beyond your baseline.', 'How often do you let the ball go untouched and see it land out?'],
    ['On a big point you get three playable volleys in one fast exchange.', 'In how many rallies do all three replies stay in bounds?'],
  ],
  volleys: [
    ['You hit a comfortable ball before it bounces, from outside the kitchen.', 'How many volleys land in without your momentum carrying you onto the kitchen line or into the kitchen?'],
    ['In one rally you get three playable volleys at a steady pace.', 'In how many rallies do you keep all three volleys legal and in bounds?'],
    ['You have a high volley. An opponent is moving through midcourt.', 'How many volleys land near their feet?'],
    ['A hard, low ball comes to your backhand on a big point.', 'How many soft backhand volleys clear the net and dip below it at the opponent’s paddle?'],
  ],
  resets_defense: [
    ['You’re set at the kitchen line when a firm shot comes at you.', 'How many blocks land in bounds?'],
    ['At the kitchen line, you try to take the speed off a hard shot.', 'How many soft blocks drop into the other kitchen?'],
    ['A shot reaches your feet in the middle of the court.', 'How many soft replies clear the net and dip below net height at the opponent’s paddle?'],
    ['You’re defending from midcourt on a close point.', 'How many of your soft replies drop into their kitchen?'],
  ],
  transition_play: [
    ['Your deep return gives you time to move toward the kitchen.', 'How often are you balanced and ready as the opponent hits?'],
    ['You move forward behind a low drop.', 'How often do you stop with your paddle ready as the opponent hits?'],
    ['Your drop floats high enough for the other team to hit down.', 'How often do you stop moving forward and get ready to defend?'],
    ['Both of you are in midcourt. A low, soft reply gives you time to advance.', 'How often do you move up together and get set before their next hit?'],
  ],
  overheads_lobs: [
    ['A high ball is within easy reach above your head.', 'How many overheads land in bounds?'],
    ['A reachable lob gives you time to aim at the open side.', 'How many overheads land on the side you picked?'],
    ['Both opponents are at the kitchen line. You try to lob over them.', 'How many lobs clear their reach and land in bounds?'],
    ['On a big point a lob goes over you. Your partner has a clearer path to chase it.', 'How often do you call “switch” and cover the side your partner leaves?'],
  ],
  positioning: [
    ['Your team served. The other team returns the ball.', 'How often do you let the return bounce before your team hits it?'],
    ['Your partner moves wide toward the sideline at the kitchen.', 'How often do you shift with them to close the gap in the middle?'],
    ['A playable ball comes between you and your partner.', 'How often do you call “mine” or “yours” early enough for one player to take it?'],
    ['Your partner gets pulled wide during a fast rally.', 'How often do you cover the middle and move back when they recover?'],
  ],
  strategy: [
    ['You’re off balance and have to hit from below net height.', 'How often do you choose a soft reply instead of trying to hit a winner?'],
    ['You’ve missed two hard attacks on low balls. Another similar ball arrives.', 'How often do you switch to a controlled soft shot?'],
    ['Diagonal attacks keep pulling your partner wide and leaving the middle open.', 'How often do you choose a low, soft reply to give your partner time to recover?'],
    ['On a big point you’re off balance with the ball below net height.', 'How often do you choose a controlled soft reply?'],
  ],
};

export const QUESTION_BANK_V4: readonly AssessmentItem[] = Object.freeze(QUESTION_BANK_V3.map(item => {
  const stage = Number(item.itemKey.split('_').at(-1));
  const [situation, text] = prompts[item.subskill][stage];
  const rally = item.observation!.unit === 'rally';
  return {
    ...item, version: 4, itemKey: `v4_${item.subskill}_${stage}`, situation, text,
    prerequisite: item.prerequisite ? { itemKey: item.prerequisite.itemKey!.replace(/^v3_/, 'v4_') } : null,
    observation: { ...item.observation!, note: rally
      ? 'Count 10 rallies where you get all three chances. One rally counts once, only if all three succeed.'
      : 'Count the action in 10 similar chances in recent doubles games. The point can go either way.' },
  };
}));
