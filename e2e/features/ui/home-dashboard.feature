# language: es
@ui @home @regression
Característica: Dashboard de inicio
  Para controlar mi situación mensual
  Como usuario autenticado
  Quiero que los stats reaccionen a transacciones y poder navegar meses

  Antecedentes:
    Dado que existe un usuario autenticado en el navegador
    Y que existe una categoría "Dashboard UI" por API

  Escenario: Los stats se actualizan tras ingreso, gasto y reembolso
    Cuando abro la página de inicio
    Y creo un ingreso "Sueldo" de 2000 con clasificación "A"
    Entonces el stat "Ingresos" muestra "EUR 2.000,00"
    Y el stat "Ahorro" muestra "+EUR 2.000,00"
    Cuando creo un gasto en "Dashboard UI" llamado "Compra" por 500
    Entonces el stat "Gastos" muestra "EUR 500,00"
    Y el stat "Ahorro" muestra "+EUR 1.500,00"
    Cuando creo un reembolso en "Dashboard UI" llamado "Reembolso" por 100
    Entonces el stat "Gastos" muestra "EUR 400,00"
    Y el stat "Ahorro" muestra "+EUR 1.600,00"
    Y no hay errores críticos en la consola

  Escenario: Navegación prev/next actualiza mes y lista
    Dado que existe una transacción "Mes pasado" de 100 del mes pasado por API en "Dashboard UI"
    Cuando abro la página de inicio
    Entonces no veo la transacción "Mes pasado"
    Cuando navego al mes anterior
    Entonces veo la transacción "Mes pasado"
    Y el título del mes cambia
    Cuando navego al mes siguiente
    Entonces no veo la transacción "Mes pasado"
    Y no hay errores críticos en la consola

  Escenario: Las flechas de mes funcionan en escritorio ancho y compacto
    Cuando abro la página de inicio
    Y configuro el inicio en modo escritorio
    Y redimensiono el inicio al ancho de escritorio 1280
    Entonces las flechas del mes están visibles y no se superponen
    Cuando navego al mes siguiente
    Entonces las flechas del mes están visibles y no se superponen
    Cuando redimensiono el inicio al ancho de escritorio 768
    Entonces las flechas del mes están visibles y no se superponen
    Cuando navego al mes siguiente
    Entonces las flechas del mes están visibles y no se superponen
    Y no hay errores críticos en la consola

  Escenario: Toggle de ojo oculta ingresos y ahorro
    Cuando abro la página de inicio
    Y creo un ingreso "Sueldo" de 2000 con clasificación "A"
    Y hago clic en el botón de ojo
    Entonces los valores de ingresos y ahorro aparecen difuminados
    Cuando hago clic en el botón de ojo
    Entonces los valores de ingresos y ahorro no aparecen difuminados
    Y no hay errores críticos en la consola

  Escenario: Analítica, controles y tooltips en escritorio
    Cuando abro la página de inicio
    Y configuro el inicio en modo escritorio
    Y redimensiono el inicio al ancho de escritorio 1280
    Entonces el selector muestra mes y año completos sin preposición
    Y el panel de analítica muestra sus cuatro pestañas
    Y el acceso de Resumen no aparece en la navegación de escritorio
    Y el selector de mes está centrado y destacado
    Cuando creo un ingreso "Analítica sueldo" de 2100 con clasificación "A" y con IVA cero
    Y creo un gasto en "Dashboard UI" llamado "Analítica compra" por 500
    Y creo un gasto fijo en "Dashboard UI" llamado "Analítica fijo" por 300
    Entonces el resultado de analítica "Ingresos" muestra "EUR 2.100,00"
    Y el resultado de analítica "Gastos netos" muestra "EUR 800,00"
    Y el tooltip del gráfico "Ritmo de gasto" muestra un valor en euros
    Cuando abro la pestaña de analítica "Categorías"
    Entonces la categoría "Dashboard UI" de analítica muestra "EUR 800,00"
    Y el gráfico de distribución se puede explorar con teclado
    Y la leyenda "Fijo vs Variable" de analítica contiene "Fijo: EUR 300,00"
    Y la leyenda "Fijo vs Variable" de analítica contiene "Variable: EUR 500,00"
    Y la página no tiene desbordamiento horizontal
    Cuando hago clic en el botón de ojo
    Entonces los valores de ingresos y ahorro aparecen difuminados
    Y la privacidad indica importes ocultos
    Cuando hago clic en el botón de ojo
    Entonces los valores de ingresos y ahorro no aparecen difuminados
    Y la privacidad indica importes visibles
    Cuando abro la pestaña de analítica "Evolución"
    Entonces el tooltip del gráfico "Últimos seis meses" muestra un valor en euros
    Cuando abro la pestaña de analítica "Resumen"
    Entonces la pestaña de analítica "Resumen" queda seleccionada
    Cuando abro la pestaña de analítica "Metas"
    Entonces la pestaña de analítica "Metas" queda seleccionada
    Cuando activo nueva transacción desde los controles de inicio
    Entonces el formulario de nueva transacción está abierto
    Cuando redimensiono el inicio al ancho de escritorio 768
    Entonces el diseño de inicio cabe en el viewport
    Y no hay errores críticos en la consola

  Escenario: Resumen en escritorio redirige a la analítica de inicio
    Cuando abro la página de inicio
    Y configuro el inicio en modo escritorio
    Y abro la ruta de Resumen en modo escritorio
    Entonces Resumen redirige a la analítica de inicio
    Y no hay errores críticos en la consola

  Escenario: El selector de mes salta directamente a otro mes
    Dado que existe una transacción "Mes pasado" de 100 del mes pasado por API en "Dashboard UI"
    Cuando abro la página de inicio
    Entonces no veo la transacción "Mes pasado"
    Cuando abro el selector del mes pasado
    Entonces veo la transacción "Mes pasado"
    Y no hay errores críticos en la consola

  Escenario: Inicio móvil preservado en viewport estrecho
    Cuando abro la página de inicio
    Y mantengo el modo móvil en viewport 390
    Entonces el inicio móvil conserva su estructura
    Y el acceso de Resumen está disponible en la navegación móvil
    Cuando abro Resumen desde la navegación móvil
    Entonces la ruta de Resumen sigue disponible
