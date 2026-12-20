// Preserve the original drivers. Later entrants get a short given name
// and surname from their stable roster index, never their qualifying rank.
const originals='Mitch Jess Damo Bec Josh Dylan Kylie Jai Mel Corey Jaiya Ben Jade Blake Dani Baz Ash Brock Mick Jay Loz Pat Luke Steve Tay Jack Maddie Cam Izzy Sam Rach Daz Zac Leah Matt Rhys'.split(' ');
const given='Aaron Ali Andy Ash Ava Beau Bec Ben Bree Brett Cam Casey Chad Chris Cleo Clint Cody Cole Dale Dan Deb Dom Drew Elle Em Finn Gabe Gabi Gus Hana Harry Heath Holly Hugo Isaac Jai Jake Jas Jen Jess Jo Joe Joel Josh Kai Kara Kate Kay Kim Kyle Lara Lee Leon Lex Liam Lina Liv Luca Lucy Luke Mae Max Mia Miles Milo Mira Mo Molly Ned Nick Nina Noah Noel Ollie Peta Pete Raj Ray Remi Rob Ross Ruby Ryan Sam Sara Sean Seth Shane Skye Sonya Tash Teo Tess Theo Toby Tom Troy Ty Uma Vic Will Yana Zac Zoe'.split(' ');
const family='Bell Tran Ng Cole Hall Day Fox Khan Roy Lee Dunn Tan Shaw Park Dean Reed Lowe Kemp Ho Hart Lam Wang Cook Gray Nash Pham West Frost Ford Hunt Diaz Boyd Page Chen Lu Reid Wong King Hill Wood Dale Kent Long Ward Finn Snow Yu Chan Ross May Lane Webb Cox Ali Wu Sims Moss Pike Kirk Yuill Hoang Le Orr Bui Todd Best Gill Bird Lim'.split(' ');
export function driverName(index){
 if(originals[index])return originals[index];
 const n=index-originals.length;
 const first=given[n%given.length],round=Math.floor(n/given.length);
 const last=family[(n%given.length*19+round)%family.length];
 return first+' '+last;
}
