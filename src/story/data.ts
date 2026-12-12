import {pad} from '../battle/story'
export const concepts=[
 {name:'Wait for the chime',shot:1,alt:'The model city, a crimson scarf in the doorway of the 6 train and six inspectors in white.'},
 {name:'Five taxis',shot:11,alt:'A chase across five taxi roofs and a leap between two fire escapes.'},
 {name:'The rival',shot:18,alt:'Blue rain hangs in the air. Black Crown rises from a red reflection as the street splits.'},
 {name:'Six tails',shot:30,alt:'Six ribbons tear open the picture. Red flies over the brass rim and his black crown tumbles separately.'}
].map((p,i)=>({...p,src:'/concepts/board-'+pad(i+1)+'.png'}))
