const gameArt=['gem','mine','lights','shift','three','four','maze','signal','catch','word'];
const workshopArt=['board','budget','habit','pantry','invoice','focus','notes','stock','trip','unit'];
export function projectArt(index:number){return index<10?`/card${index}.jpg`:index<20?`/art/${gameArt[index-10]}.webp`:`/art/${workshopArt[index-20]}.webp`}
