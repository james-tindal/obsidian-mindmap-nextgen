export default {
  commands: {
    unpinned: 'Abrir mapa mental sin fijar',
    pinned: 'Abrir mapa mental fijado',
  },
  menu: {
    copyScreenshot: 'Copiar captura de pantalla',
    collapseAll: 'Contraer todo',
    toolbar: {
      toolbar: 'barra de herramientas',
      show: 'Mostrar',
      hide: 'Ocultar',
    },
    pin: {
      pin: 'Fijar',
      unpin: 'Desfijar',
    }
  },
  fileSettingsButton: 'Editar ajustes del mapa mental',
  blockSettingsButton: 'Editar ajustes del bloque',
  settings: {
    explanations: {
      file: [
        'Para ajustar la configuración de un archivo concreto, haz clic en el botón',
        'de la esquina superior derecha de una pestaña de Markdown o de mapa mental.',
      ],
      codeBlock: [
        'Para modificar la configuración de cada bloque de código, pasa el cursor sobre él y haz clic en el botón',
        'que aparece en la esquina superior derecha.',
      ],
    },
    level: {
      global: 'global',
      file: 'archivo',
      codeBlock: 'bloque de código',
    },
    sectionHeadings: {
      coloring: 'Coloración',
      thickness: {
        heading: 'Grosor',
        subHeading: 'Medido en píxeles'
      },
      screenshots: {
        heading: 'Capturas de pantalla',
        subHeading: 'Elige el aspecto de tus capturas de pantalla',
      },
      markmap: {
        heading: 'Ajustes de Markmap',
        subHeading: 'Ajustes para configurar cómo Markmap dibuja los mapas mentales',
      },
    },
    settings: {
      splitDirection: {
        name: 'Dirección de la división',
        description: 'Dirección en la que se divide la ventana al abrir un mapa mental',
        horizontal: 'Horizontal',
        vertical: 'Vertical',
      },
      highlight: {
        name: 'Resaltar mapa mental en línea',
        description: 'Usa un color de fondo contrastante para los mapas mentales en línea',
      },
      titleAsRootNode: {
        name: 'Usar el título como nodo raíz',
        description: 'Si está activado, el nodo raíz del mapa mental será el título del documento',
      },
      coloring: {
        name: 'Método de coloración',
        depth: 'Coloración por profundidad',
        branch: 'Coloración por rama',
        single: 'Un solo color',
        description: {
          branch: 'En el modo por rama, los colores se eligen al azar',
          depth: 'En el modo por profundidad, las ramas se colorean según su profundidad en el mapa mental',
          single: 'En el modo de un solo color, todas las ramas tienen el mismo color'
        },
      },
      depth1Color: {
        name: 'Color de profundidad 1',
        description: 'Color del primer nivel del mapa mental',
      },
      depth2Color: {
        name: 'Color de profundidad 2',
        description: 'Color del segundo nivel del mapa mental',
      },
      depth3Color: {
        name: 'Color de profundidad 3',
        description: 'Color del tercer nivel del mapa mental',
      },
      defaultColor: {
        singleName: 'Color',
        name: 'Color predeterminado',
        description: 'Color del cuarto nivel en adelante',
      },
      colorFreezeLevel: {
        name: 'Nivel de congelación del color',
        description: 'Todas las ramas hijas usarán el color de su nodo ancestro a partir del nivel de congelación',
        placeholder: 'Ejemplo: 3'
      },
      depth1Thickness: 'Profundidad 1',
      depth2Thickness: 'Profundidad 2',
      depth3Thickness: 'Profundidad 3',
      defaultThickness: 'Predeterminado',
      screenshotTextColor: {
        name: 'Color del texto de la captura',
        description: 'Color del texto de la captura de pantalla. Activa y desactiva el interruptor para deshabilitar o habilitar este color en la captura',
      },
      screenshotBgStyle: {
        name: 'Estilo de fondo de la captura',
        description: 'Selecciona el estilo de fondo de la captura de pantalla; al usar "Color" se utilizará el valor del selector de color',
        transparent: 'Transparente',
        color: 'Color',
        theme: 'Tema',
      },
      nodeMinHeight: {
        name: 'Altura mínima del nodo',
        description: 'Altura mínima de los nodos del mapa mental',
        placeholder: 'Ejemplo: 16',
      },
      lineHeight: {
        name: 'Interlineado del texto del nodo',
        description: 'Interlineado del contenido de los nodos del mapa mental',
        placeholder: 'Ejemplo: 1em',
      },
      spacingVertical: {
        name: 'Espaciado vertical',
        description: 'Espaciado vertical de los nodos del mapa mental',
        placeholder: 'Ejemplo: 5',
      },
      spacingHorizontal: {
        name: 'Espaciado horizontal',
        description: 'Espaciado horizontal de los nodos del mapa mental',
        placeholder: 'Ejemplo: 80',
      },
      paddingX: {
        name: 'Relleno horizontal',
        description: 'Espacio previo al contenido de los nodos del mapa mental',
        placeholder: 'Ejemplo: 8',
      },
      initialExpandLevel: {
        name: 'Nivel de expansión inicial',
        description: 'Establece la profundidad inicial del mapa mental. 0 significa que todos los nodos están contraídos, '
                   + '1 significa que solo el nodo raíz está expandido, etc. Para expandir todos los nodos, establécelo en -1',
        placeholder: 'Ejemplo: 2',
      },
      animationDuration: {
        name: 'Duración de la animación',
        description: 'Duración de la animación al plegar o desplegar un nodo',
        placeholder: 'Ejemplo: 500',
      },
      maxWidth: {
        name: 'Ancho máximo',
        description: 'Ancho máximo de cada nodo. 0 para no tener límite',
        placeholder: 'Ejemplo: 130',
      },
    },
  },
}
