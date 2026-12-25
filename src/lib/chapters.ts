/** The story told while scrolling, in everyday words. Chapter 0 is the opening; these are 1 to 11. */
export type Chapter = {
  name: string;
  title: string;
  text: string;
  /** What a developer calls it. */
  term?: string;
  /** What the same piece is in the real app beside the toy one. */
  real?: string;
  play?: 'tap' | 'net' | 'both';
};

export const chapters: Chapter[] = [
  {
    name: 'Empty page',
    title: 'Every screen starts empty',
    text: 'Think of a plot of land with the rooms marked out. Nothing is built yet, but each part of the screen has its place.',
    term: 'Scaffold',
    real: 'the Savings jars screen, before anything is on it.',
  },
  {
    name: 'Top bar',
    title: 'A sign goes on top',
    text: 'Like the name board above a shop, the top bar tells you where you are.',
    term: 'AppBar',
    real: 'the screen’s name, with your total savings under it.',
  },
  {
    name: 'Card',
    title: 'A card shows what matters',
    text: 'The most important thing gets its own box, so your eye finds it first. The toy one will count your taps.',
    term: 'Card',
    real: 'a jar for one goal. The coins show how full it is.',
  },
  {
    name: 'List',
    title: 'One row, used many times',
    text: 'I design a single row, then the app repeats it like a rubber stamp. Ten rows or ten thousand, it is the same stamp.',
    term: 'ListTile',
    real: 'one jar card, repeated for every goal you add.',
  },
  {
    name: 'Menu',
    title: 'A menu you can reach',
    text: 'Like the buttons in a lift, it takes you to each part of the app. It sits at the bottom because that is where your thumb is.',
    term: 'NavigationBar',
    real: 'four tabs, and a circle that marks the open one.',
  },
  {
    name: 'Button',
    title: 'One button for the main job',
    text: 'It floats above everything, so it is always there when you need it. Go on, press it.',
    term: 'FloatingActionButton',
    real: 'the white plus. It adds a new jar, and sits at the top.',
    play: 'tap',
  },
  {
    name: 'Memory',
    title: 'The app remembers your tap',
    text: 'Like a scoreboard, the number changes the moment you press. You never sit and wait for it.',
    term: 'State',
    play: 'tap',
  },
  {
    name: 'Internet',
    title: 'Then your tap leaves the phone',
    text: 'What if the signal drops, like in a lift? Switch the internet off and send a few taps. They wait safely, and go when it is back.',
    play: 'both',
  },
  {
    name: 'Gatekeeper',
    title: 'A gatekeeper checks it',
    text: 'A computer far away asks: who sent this, and is it allowed? Only good requests get through.',
    term: 'Server',
    play: 'tap',
  },
  {
    name: 'Record book',
    title: 'It is written down for good',
    text: 'Like a bank’s record book, it keeps everything safe. Lose your phone, sign in on a new one, and your things are still there.',
    term: 'Database',
    play: 'tap',
  },
  {
    name: 'Back home',
    title: 'And the answer comes back',
    text: 'All of that happens each time you press a button. I build the part you hold in your hand, and make sure it works with the rest.',
    play: 'both',
  },
];
