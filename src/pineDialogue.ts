export const recordings = {
 mara: 'Morning, traveler. I’m Mara. Press a seed into one of these beds, then give it a little time. When the tops turn gold, pull the carrots and bring them to Ivo at Northbridge Market.',
 ivo: 'Good to see you at the market. I’m Ivo. Willowbend carrots fetch five coins each at my counter. Bring me four and you’ll fill my first order. After that, I’ll buy whatever you can carry.',
 lin: 'Have you heard the ducks down at Ember Shore? I’m Lin. Look for deer near Slatewatch and sheep near Willowbend. Get close enough to observe them, but don’t rush the deer. They spook easily.',
 oren: 'Mind the crates by the road. I’m Oren. You can push one on foot, or nudge it with the rover. The east road takes you back to the outpost. For the summit, take the northwest fork.',
 ren: 'Ren, district courier. You’ll find the market just south of the central tower. If you’re heading for Juniper Crossing, pick up the northwest road past Slatewatch. It’s a long walk, but there’s a pickup out there.',
 tessa: 'I’m Tessa. That rover will take you a long way if you treat it right. Brake before a sharp turn, not halfway through it. And whatever you do, keep the wheels out of deep water.',
 suri: 'Ranger Suri. Three relays went dark, but the district never stopped moving. Start with the nearest marker on your map. Once all three are online, report back here and we’ll check the network together.',
 'mara-seeds': 'Out of seeds? Here, take six of mine. Try the beds just south of my stall. Come back when the tops turn gold and the carrots should pull right out.',
 'ivo-sale': 'Those are fine carrots. I’ll take the whole lot at five coins apiece. The payment’s in your pouch. Bring me another batch whenever Willowbend has one ready.',
 'lin-complete': 'Deer, sheep, and duck. You found all three! That’s a complete district field guide. Leave those notes in your journal. The next traveler might want to know where to look.',
} as const;
export type Recording=keyof typeof recordings;

/** Field-radio calls from Dispatch: /world/voices/dispatch-<id>.mp3, with these captions. */
export const dispatchLines = {
 'relay-1': 'Dispatch to ranger. First relay is back on the air. Two more to go.',
 'relay-2': 'Copy that, second relay is up. One left, and the whole valley can hear us again.',
 'relay-3': 'All three relays are online. Nice work. Head back to the outpost and report in.',
 restored: 'Network restored. Wait, there’s a storm message buried in the static. Get to Juniper Crossing and recover the survey dispatch.',
 crossing: 'You’ve got the dispatch. It charts a second surge. Take the coastal frequency to the signal desk at Glasswater Harbor.',
 'harbor-warned': 'Warning received, harbor. Secure the mooring lines and open the storm shelter.',
 'harbor-ready': 'Boats are tied down and the crew is under cover. Head back to the signal desk and confirm the all clear.',
 'harbor-clear': 'All clear, harbor. The dock is open again. One last job: align the Frostline beacon up on the ridge.',
 beacon: 'Beacon’s lit. Every settlement can hear us now. Great work out there, ranger. The valley is listening.',
 'law-report': 'All units, a witness just called one in. Deputies, start rolling.',
 'law-shots': 'Shots fired! All units respond. Treat the suspect as armed.',
 'law-robbery': 'Robbery in progress. I need a car on that address right now.',
 'law-lost': 'We’ve lost sight of them. Sweep the area, they can’t have gone far.',
 'law-clear': 'All units, stand down. The trail has gone cold.',
 raid: 'Ranger, rustlers are trampling the beds at Willowbend farm. Get down there!',
} as const;
export type DispatchId=keyof typeof dispatchLines;
