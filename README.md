# Miniaturas de S3 con AWS Lambda

Subí un JPEG o PNG al bucket de entrada y Lambda guarda una miniatura en el bucket de salida. AWS SAM despliega la función en un contenedor para instalar sharp en el entorno correcto.

## Requisitos

- Linux, macOS o WSL con Bash, Git y Docker en ejecución. Para ARM, necesitás soporte para construir imágenes Linux x86-64.
- Node.js 24 con npm, AWS CLI v2 y AWS SAM CLI.
- Credenciales de una cuenta de pruebas en la partición comercial de AWS. La identidad que despliega necesita permisos para CloudFormation, S3, Lambda, IAM y ECR, además de subir, leer y borrar los objetos de prueba en los buckets que correspondan. No uses credenciales raíz.
- El despliegue puede generar cargos por almacenamiento en S3 y ECR, solicitudes, ejecución de Lambda y logs.

## Instalación

### 1. Clonar el repositorio

```bash
git clone https://github.com/frenchita/s3-lambda-thumbnails.git
cd s3-lambda-thumbnails
```

### 2. Configurar la cuenta y la región

Si usás un perfil de AWS distinto del predeterminado, seleccionalo antes de continuar. No guardes credenciales en `.env`.

```bash
cp .env.example .env
source .env
aws sts get-caller-identity
```

- `AWS_REGION`: región donde se despliegan Lambda, ambos buckets y ECR. `us-east-1` es un ejemplo; reemplazala por la región aprobada en tu cuenta si corresponde.
- `STACK_NAME`: nombre que elegís para el stack. `s3-thumbnails` es el valor de la demo. Si lo cambiás, usá un nombre corto de minúsculas y guiones, que empiece con una letra: el nombre forma parte de los nombres de los buckets.

Comprobá `Account` antes de seguir. Estas variables son para la CLI local. SAM configura `OUTPUT_BUCKET` en Lambda a partir del bucket que crea; no lo tenés que completar a mano.

### 3. Construir el proyecto

```bash
npm install
npm run build
npm run sample
sam build
```

La parte local genera `sample.png` en 640 × 480 para hacer la prueba. SAM construye por separado el contenedor de Lambda para Linux x86-64 e instala sharp dentro de él.

### 4. Desplegar

```bash
sam deploy --stack-name "$STACK_NAME" --region "$AWS_REGION" --resolve-s3 --resolve-image-repos --capabilities CAPABILITY_IAM --no-confirm-changeset --no-fail-on-empty-changeset
```

## Ejecutar y comprobar

Con el stack desplegado, obtené los nombres de los buckets y subí el PNG. La clave lleva un espacio para probar la decodificación del evento.

```bash
INPUT_BUCKET=$(aws cloudformation describe-stacks --stack-name "$STACK_NAME" --query "Stacks[0].Outputs[?OutputKey=='InputBucketName'].OutputValue | [0]" --output text)
OUTPUT_BUCKET=$(aws cloudformation describe-stacks --stack-name "$STACK_NAME" --query "Stacks[0].Outputs[?OutputKey=='OutputBucketName'].OutputValue | [0]" --output text)
aws s3 cp sample.png "s3://$INPUT_BUCKET/uploads/sample photo.png"
```

Esperá el resultado y comprobá formato y dimensiones:

```bash
aws s3api wait object-exists --bucket "$OUTPUT_BUCKET" --key 'thumbnails/sample photo.png.jpg'
aws s3 cp "s3://$OUTPUT_BUCKET/thumbnails/sample photo.png.jpg" thumbnail.jpg
npm run check
```

Última línea esperada:

```text
jpeg 320x240
```

Para repetir la prueba sin confundir la miniatura nueva con una anterior, usá otra clave de origen y ajustá la clave que esperás y descargás. La función acepta JPEG y PNG detectados por contenido, limita el objeto a 10 MiB y la decodificación a 24 millones de píxeles. El resultado cabe dentro de 320 × 320 sin ampliar el original. El bucket de destino no dispara la función.

## Estructura

```text
.
├── .dockerignore      # Excluye artefactos locales y la configuración de la CLI.
├── .env.example      # Región y nombre del stack de ejemplo.
├── .gitignore        # Excluye dependencias, builds y archivos de prueba.
├── Dockerfile        # Compila TypeScript y prepara el runtime de Lambda.
├── package.json      # Dependencias y scripts de compilación y prueba.
├── template.yaml     # Buckets, evento, función, permisos y grupo de logs.
├── tsconfig.json     # Configuración de compilación de TypeScript.
└── src
    ├── demo.ts       # Genera el PNG y valida el JPEG descargado.
    └── index.ts      # Handler que lee el original y escribe la miniatura.
```

## Limpieza

En la misma terminal, verificá que las dos variables de bucket correspondan al stack de la demo. El borrado recursivo elimina todos sus objetos. Si abriste otra terminal, cargá `.env` y recuperá los nombres con las consultas de la sección anterior, sin repetir la carga. No habilites versionado para esta prueba: los comandos no vacían versiones anteriores.

```bash
aws s3 rm "s3://$INPUT_BUCKET" --recursive
aws s3 rm "s3://$OUTPUT_BUCKET" --recursive
sam delete --stack-name "$STACK_NAME" --region "$AWS_REGION"
```

Confirmá la eliminación cuando SAM lo pida. Comprobá que se eliminó el stack y que no quedó el repositorio de imágenes dedicado que creó SAM. Si SAM no logra eliminarlo, revisá los permisos de ECR y borrá ese repositorio desde la consola tras verificar que no lo usa otro despliegue. No borres recursos compartidos de SAM para limpiar esta prueba.

## Solución de problemas

- `Unable to locate credentials`: autenticá el perfil de la cuenta de pruebas y comprobalo con la llamada a STS de la instalación.
- `An error occurred (AccessDenied) when calling the PutObject operation: Access Denied`: para una carga desde la CLI, revisá los permisos de tu identidad local sobre la clave de origen. Para un fallo en Lambda, revisá el rol de ejecución y la clave de destino.
- `Waiter ObjectExists failed: Max attempts exceeded`: comprobá el prefijo `uploads/`, la clave esperada y los logs en `/aws/lambda/<nombre-del-stack>-thumbnail`. Si todavía no existe el stream de una invocación, revisá el evento y el bucket en el que hiciste la carga.
- `Could not load the "sharp" module using the linux-x64 runtime`: construí con el Dockerfile del repositorio, instalá las dependencias opcionales en el contenedor y no copies `node_modules` desde el host.
- `The bucket you tried to delete is not empty`: vaciá ambos buckets. Si habilitaste el versionado fuera de este ejemplo, eliminá también las versiones y los marcadores de borrado antes de volver a ejecutar la limpieza.

## Licencia

Dominio público ([The Unlicense](https://unlicense.org)). Podés usar, copiar, modificar, distribuir y vender este código, para lo que quieras, sin pedir permiso y sin nombrar al autor. Ver [LICENSE](LICENSE).

---

📖 Tutorial completo: https://danielsegovia.com/tutoriales/procesar-archivos-s3-lambda-miniaturas/
