// Personal finance quotes shown on the login screen. Only widely documented
// quotes with their commonly accepted attribution, translated to Spanish.
const FINANCE_QUOTES = [
  { text: 'Regla número uno: nunca pierdas dinero. Regla número dos: nunca olvides la regla número uno.', author: 'Warren Buffett' },
  { text: 'El precio es lo que pagás; el valor es lo que obtenés.', author: 'Warren Buffett' },
  { text: 'Sé temeroso cuando los demás son codiciosos, y codicioso cuando los demás son temerosos.', author: 'Warren Buffett' },
  { text: 'Alguien está sentado a la sombra hoy porque alguien plantó un árbol hace mucho tiempo.', author: 'Warren Buffett' },
  { text: 'El riesgo viene de no saber lo que estás haciendo.', author: 'Warren Buffett' },
  { text: 'Solo cuando baja la marea se descubre quién estaba nadando desnudo.', author: 'Warren Buffett' },
  { text: 'La mejor inversión que podés hacer es en vos mismo.', author: 'Warren Buffett' },
  { text: 'Nuestro período de tenencia favorito es para siempre.', author: 'Warren Buffett' },
  { text: 'Es mucho mejor comprar una empresa maravillosa a un precio razonable que una empresa razonable a un precio maravilloso.', author: 'Warren Buffett' },
  { text: 'Cuidate de los pequeños gastos: una pequeña grieta hunde un gran barco.', author: 'Benjamin Franklin' },
  { text: 'Un centavo ahorrado son dos centavos limpios.', author: 'Benjamin Franklin' },
  { text: 'El que sale a pedir prestado vuelve con penas.', author: 'Benjamin Franklin' },
  { text: 'Recordá que el tiempo es dinero.', author: 'Benjamin Franklin' },
  { text: 'El principal problema del inversor, e incluso su peor enemigo, probablemente sea él mismo.', author: 'Benjamin Graham' },
  { text: 'En el corto plazo el mercado es una máquina de votar; en el largo plazo, una balanza.', author: 'Benjamin Graham' },
  { text: 'La primera regla del interés compuesto: nunca lo interrumpas innecesariamente.', author: 'Charlie Munger' },
  { text: 'El gran dinero no está en comprar ni en vender, sino en esperar.', author: 'Charlie Munger' },
  { text: 'Pasá cada día intentando ser un poco más sabio de lo que eras cuando te levantaste.', author: 'Charlie Munger' },
  { text: 'No busques la aguja en el pajar. Comprá el pajar.', author: 'John C. Bogle' },
  { text: 'El tiempo es tu amigo; el impulso es tu enemigo.', author: 'John C. Bogle' },
  { text: 'En la inversión, obtenés aquello por lo que no pagás.', author: 'John C. Bogle' },
  { text: 'No importa cuánto dinero ganás, sino cuánto conservás.', author: 'Robert Kiyosaki' },
  { text: 'Los ricos compran activos. Los pobres solo tienen gastos.', author: 'Robert Kiyosaki' },
  { text: 'La inteligencia resuelve problemas y produce dinero. El dinero sin inteligencia financiera se va rápido.', author: 'Robert Kiyosaki' },
  { text: 'Tenés que decirle a tu dinero adónde ir, o vas a terminar preguntándote adónde se fue.', author: 'Dave Ramsey' },
  { text: 'Si hoy vivís como nadie, mañana vas a poder vivir como nadie.', author: 'Dave Ramsey' },
  { text: 'La riqueza es lo que no se ve.', author: 'Morgan Housel' },
  { text: 'El ahorro es la distancia entre tu ego y tus ingresos.', author: 'Morgan Housel' },
  { text: 'La habilidad financiera más difícil es lograr que la meta deje de moverse.', author: 'Morgan Housel' },
  { text: 'Que te vaya bien con el dinero tiene poco que ver con la inteligencia y mucho con el comportamiento.', author: 'Morgan Housel' },
  { text: 'No es pobre el que tiene poco, sino el que desea más.', author: 'Séneca' },
  { text: 'Las riquezas sirven al sabio y gobiernan al necio.', author: 'Séneca' },
  { text: 'La riqueza no consiste en tener grandes posesiones, sino en tener pocas necesidades.', author: 'Epicteto' },
  { text: 'Sabé qué tenés y sabé por qué lo tenés.', author: 'Peter Lynch' },
  { text: 'Se perdió mucho más dinero preparándose para las caídas del mercado que en las caídas mismas.', author: 'Peter Lynch' },
  { text: 'Detrás de cada acción hay una empresa. Averiguá qué está haciendo.', author: 'Peter Lynch' },
  { text: 'Las cuatro palabras más peligrosas al invertir son: «esta vez es distinto».', author: 'John Templeton' },
  { text: 'Los mercados alcistas nacen en el pesimismo, crecen en el escepticismo, maduran en el optimismo y mueren en la euforia.', author: 'John Templeton' },
  { text: 'Invertir debería parecerse a mirar cómo se seca la pintura o cómo crece el pasto. Si querés emoción, andá a Las Vegas.', author: 'Paul Samuelson' },
  { text: 'Ingreso anual, veinte libras; gasto anual, diecinueve con seis: felicidad. Gasto anual, veinte con seis: miseria.', author: 'Charles Dickens' },
  { text: 'Nunca gastes tu dinero antes de tenerlo.', author: 'Thomas Jefferson' }
];

// A random quote that differs from the one shown last time.
function pickFinanceQuote() {
  let last = -1;
  try { last = Number(localStorage.getItem('pate_last_quote') ?? -1); } catch { /* storage unavailable */ }
  let index = Math.floor(Math.random() * FINANCE_QUOTES.length);
  if (index === last) index = (index + 1 + Math.floor(Math.random() * (FINANCE_QUOTES.length - 1))) % FINANCE_QUOTES.length;
  try { localStorage.setItem('pate_last_quote', String(index)); } catch { /* storage unavailable */ }
  return FINANCE_QUOTES[index];
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FINANCE_QUOTES, pickFinanceQuote };
}
