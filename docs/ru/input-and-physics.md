# Ввод и физика

## Клавиатура

Ввод читается через `scene.input` — это общий `game.input`.

```js
this.input.isDown('ArrowLeft');   // удерживается
this.input.isJustDown('Space');   // нажата в этом кадре
this.input.isJustUp('KeyR');      // отпущена в этом кадре
this.input.isAnyDown(['KeyA', 'ArrowLeft']);
this.input.areDown(['ShiftLeft', 'KeyW']);
```

Коды — значения `KeyboardEvent.code`: `KeyA`, `Digit1`, `ArrowUp`, `Space`, `Escape`, `ShiftLeft` и т.д. Фронты кадра очищаются в конце каждого цикла.

```js
update() {
  if (this.input.isJustDown('Escape')) this.game.togglePause();
  if (this.input.isJustDown('Space')) this.jump();
}
```

### Действия

```js
this.input.addAction('left', ['ArrowLeft', 'KeyA']);
this.input.addAction('right', ['ArrowRight', 'KeyD']);
this.input.addAction('jump', ['Space', 'ArrowUp', 'KeyW']);
this.input.addAction('dash', ['ShiftLeft']);

update() {
  if (this.input.actionDown('jump')) this.jump();
  if (this.input.actionJustDown('dash')) this.dash();
}
```

Методы: `addAction`, `setKeybinding`, `actionDown`, `actionJustDown`, `actionJustUp`. Менеджер ввода и игра шлют `action-down` / `action-up` с `(name, code)`.

### Комбинации клавиш

Действия — это список «ИЛИ» (достаточно любой клавиши). Комбинации — «И» (нужны все):

```js
this.input.addKeyCombo('dash', ['ShiftLeft', 'KeyD']);
this.input.addKeyCombo('screenshot', ['ControlLeft', 'ShiftLeft', 'KeyS']);

update() {
  if (this.input.keyComboDown('dash')) this.dash();
  if (this.input.keyComboJustDown('screenshot')) this.saveShot();
}
```

`keyComboDown` срабатывает постоянно, пока комбинация удерживается; `keyComboJustDown` — в кадр, когда комбинация стала полной.

### Перехват клавиш

```js
this.input.capture(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
this.input.releaseCapture('Space');
```

События клавиатуры, пришедшие в HTML-элементы `input`, `textarea`, `select` или `contentEditable`, игнорируются: печать в формах на странице не управляет игрой и не блокируется через `preventDefault()`. Если клавиша была зажата до перевода фокуса в поле ввода, `keyup` над полем всё равно корректно её отпустит. Потеря фокуса окна (`blur`) сбрасывает зажатые клавиши, указатели и перетаскивание и эмитит `action-up` для удерживаемых действий.

## Указатель и тач

```js
const p = this.input.pointer;
p.x, p.y;             // экранные/логические координаты
p.worldX, p.worldY;   // через камеру сцены
p.isDown;
p.justDown;
p.justUp;
p.downTime;
p.button;             // 0 — левая, 1 — средняя, 2 — правая
this.input.wheelDelta;
this.input.pointers;  // Map<pointerId, {x, y, isDown}>
```

`worldX/worldY` обновляются в начале обновления каждой сцены; при нескольких активных сценах они соответствуют камере последней обновлённой сцены (виджеты `Button`/`Joystick`/`Slider`/`Toggle` переводят координаты через камеру своей сцены). `wheelDelta` суммирует все события колеса за кадр и сбрасывается в `0` после кадра. Мышь, перо и касания используют единый API (`pointerdown`, `pointermove`, `pointerup`/`pointercancel`). Остальные пальцы видны в `input.pointers`; если основной палец отпущен, пока другой ещё касается экрана, роль основного указателя переходит к оставшемуся касанию (активное перетаскивание при этом завершается). Виджеты по-прежнему работают с одним основным указателем.

```js
update() {
  if (this.input.pointer.justDown) {
    const { x, y } = this.camera.screenToWorld(
      this.input.pointer.x,
      this.input.pointer.y
    );
    this.spawnAt(x, y);
  }
}
```

### Перетаскивание

```js
this.input.enableDrag(this.card, {
  dragX: true,          // false фиксирует ось
  dragY: true,
  onDragStart: (object) => object.setDepth(999),
  onDrag: (object, pointer) => {},
  onDragEnd: (object) => object.setDepth(1)
});

this.input.disableDrag(this.card);
// или: this.card.setDraggable(true, { onDragEnd: ... });
```

HUD-объекты перетаскиваются в экранных координатах, мировые — в мировых. Физические ограничения не применяются: объект позиционируется напрямую. `object.destroy()` автоматически убирает объект из списка перетаскиваемых и корректно завершает активное перетаскивание (`isDragged` сбрасывается, `onDragEnd` вызывается один раз, поэтому вызывать `destroy()` внутри `onDragEnd` безопасно). `disableDrag()` и `game.pause()` тоже сразу завершают активное перетаскивание.

### Интерактивные объекты

Любой объект может слать события указателя без обёртки `Button`:

```js
const card = this.add.rect(200, 160, 120, 160, '#313244', 10)
  .setScrollFactor(0)
  .setInteractive({
    onClick: (object, pointer) => this.playCard(object),
    onHover: (object) => object.setScale(1.05),
    onOut: (object) => object.setScale(1),
    onDown: (object) => object.setAlpha(0.85),
    onUp: (object) => object.setAlpha(1),
    hitArea: (x, y) => x >= 0 && y >= 0 && x <= 120 && y <= 160   // локальные px
  });

card.isHovered;          // синхронизируется менеджером ввода
card.disableInteractive();
```

События: `pointerover`, `pointerout`, `pointerdown`, `pointerup`, `click` — на объекте с `(object, pointer)`. Попадание считается по боксу объекта, если не задан `hitArea` (`offsetX`/`offsetY` сдвигают бокс). `destroy()` снимает регистрацию сам. Объекты внутри `Container` проверяются через трансформацию родителя: ребёнок в `(10, 10)` контейнера в `(200, 300)` отзывается в `(210, 310)`. `object.toLocal(x, y)` переводит точку в пространство объекта, а `object.inScreenSpace()` сообщает, использует ли он или его родитель scroll factor `0`.

Указатель видят только **запущенные** сцены. Приостановленная или спящая сцена его игнорирует, `game.pause()` отключает виджеты и `setInteractive`, а `scene.setBlockInput(true)` заставляет модальную сцену перехватывать ввод для всех сцен ниже в `sceneStack`. Объекты, потерявшие hover при отключении ввода, получают `pointerout`.

## Геймпад

```js
const pad = this.input.gamepad(0);   // Gamepad | null
this.input.gamepadDown(0, 0);        // A / крест
this.input.gamepadAxis(0, 1);        // левый стик по Y
```

`this.input.gamepads` обновляется каждый кадр. Кнопки читаются как объекты с `pressed` или числовые значения.

## Обзор физики

`scene.physics` — общий `PhysicsWorld`. Тела — axis-aligned bounding boxes (AABB). Мир шагает фиксированным аккумулятором (`physics.fixedStep`, по умолчанию 1/120 с, `maxSubSteps` 6) после `scene.update()`.

```js
const player = this.add.rect(100, 100, 32, 48, '#89b4fa');
player.enablePhysics({
  gravityY: 0,
  bounce: 0.2,
  dragX: 600,
  maxVelocityX: 300,
  collideWorldBounds: true
});
```

### Конфиг тела

| Ключ | По умолчанию | Значение |
| --- | --- | --- |
| `width`, `height` | размер объекта | Размер тела |
| `offsetX/Y` | `0` | Смещение от левого верхнего угла |
| `velocityX/Y` | `0` | Начальная скорость |
| `accelerationX/Y` | `0` | Постоянное ускорение |
| `dragX/Y` | `0` | Замедление к нулю |
| `maxVelocityX/Y` | `Infinity` | Ограничение скорости |
| `gravityX/Y` | `0` | Дополнительная гравитация |
| `bounce` | `0` | Отскок `0..1` |
| `allowGravity` | `true` | Отключить гравитацию |
| `immovable` | `false` | Статичная платформа |
| `collideWorldBounds` | `false` | Ограничение `physics.bounds` |
| `isSensor` | `false` | Только пересечения, без расталкивания |
| `isCircle` | `false` | Флаг хранения; **коллизия всё равно AABB** |
| `collisionGroup` | `null` | Имя слоя для масок и матрицы коллизий |
| `collidesWith` | `null` | Массив, `Set` или `'*'` групп, с которыми тело может сталкиваться |
| `enabled` | `true` | Временно выключить |

### API тела

```js
const body = player.body;
body.setVelocity(120, 0);
body.setVelocityX(0);
body.setAcceleration(0, 900);
body.setDrag(400, 0);
body.setMaxVelocity(250, 900);
body.setGravityY(600);
body.setBounce(0.4);
body.setImmovable(true);
body.setCollideWorldBounds(true);
body.setSensor(false);
body.setEnabled(false);
body.setSize(28, 46).setOffset(2, 2);

body.setCollisionGroup('player');
body.setCollidesWith(['enemy']);      // массив, Set или '*'
body.setVelocityFromAngle(-90, 300);  // градусы, скорость
body.scene;                           // сцена-владелец; следует за object.addTo()

body.speed;
body.centerX, body.centerY;
body.blocked.up/down/left/right;
body.collisionCount;
body.onCollide = (other, selfBody) => {};
body.onWorldBounds = (selfBody) => {};
body.destroy();
```

`blocked` сбрасывается в начале интеграции и выставляется при расталкивании. В `update()` он отражает предыдущий шаг — именно это нужно для прыжков.

### Мир

```js
this.physics.setGravity(0, 1200);
this.physics.setBounds(0, 0, 3200, 600);
this.physics.clearBounds();
this.physics.timeScale = 0.5;
this.physics.enabled = false;
this.physics.debug = true;
```

Слои коллизий и наведение:

```js
this.physics.setCollisionMatrix({
  player: ['enemy', 'wall'],
  enemy: ['player', 'wall'],
  bullet: ['enemy'],
  wall: '*'
});

this.physics.moveTo(this.enemy, this.player.x, this.player.y, 180);
this.enemy.body.setVelocityFromAngle(45, 240);
```

`setCollisionMatrix(null)` очищает маску. Тела без группы считаются `'default'`; тело с `collidesWith` игнорирует группы, которых нет в списке. Когда сцена на паузе или спит, `physics.step()` пропускает её тела автоматически.

Свойства: `gravity`, `bounds`, `bodies`, `colliders`, `fixedStep`, `maxSubSteps`, `enabled`, `timeScale`, `stats`. События: `collision`, `world-bounds`.

### Коллайдеры

Регистрируйте пару **один раз**. Мир проверяет её каждый шаг; коллайдеры живут до удаления или очистки сцены.

```js
const handle = this.physics.collide(this.player, this.platforms, (player, platform) => {
  // вызывается на каждом контактном шаге (после расталкивания)
});

this.physics.overlapPair(this.player, this.coins, (player, coin) => {
  coin.destroy();
});

handle.pause();
handle.resume();
handle.remove();
```

- `collide(a, b, cb?)` — постоянное расталкивание.
- `overlapPair(a, b, cb?)` — постоянное только сообщение о пересечении.
- `addCollider(a, b, cb?, { overlapOnly })` — низкоуровневая регистрация.
- `removeCollider(handle)`.
- `collideNow(a, b, cb?)` — разовое расталкивание, возвращает `true`, если было пересечение.
- `overlap(a, b)` — разовый булев запрос.

`a` и `b` — объект, `Body`, `Group`, массив или простой объект с `x/y/width/height` (статичный прокси для запросов). Для постоянных коллайдеров нужны настоящие тела.

Колбэки получают `(objectA, objectB)`. `world.events` шлёт `collision(objectA, objectB)` на каждый контакт. События объекта:

```js
player.events.on('collide', (other) => {});
player.events.on('overlap', (other) => {});
```

Один контакт может сообщаться несколько шагов подряд, пока тела соприкасаются. Учитывайте это в одноразовой логике (уничтожение, флаги, кулдауны).

### Лучи

```js
const hit = this.physics.raycast(0, 300, 800, 300, {
  targets: this.enemies,
  includeSensors: false
});

if (hit) {
  hit.object;
  hit.body;
  hit.x, hit.y;
  hit.distance;
  hit.normalX, hit.normalY;
}
```

Без `targets` проверяются все тела. Побеждает ближайшее попадание. `raycastAll(x1, y1, x2, y2, options?)` возвращает все попадания от ближайшего к дальнему.

### Запросы

```js
const opts = { targets: this.enemies, includeSensors: true }; // оба поля необязательны
const bodies = this.physics.queryRect(100, 100, 200, 200, opts);
const underPointer = this.physics.queryPoint(pointer.worldX, pointer.worldY, opts);
const nearby = this.physics.queryCircle(player.x, player.y, 120, opts);
const anyInArea = this.physics.overlapRect(100, 100, 200, 200, opts);
const anyAtPoint = this.physics.overlapPoint(pointer.worldX, pointer.worldY, opts);
const anyNearby = this.physics.overlapCircle(player.x, player.y, 120, opts);
```

`queryRect`, `queryPoint` и `queryCircle` возвращают `Body[]`; объект доступен через `.object`. `overlapRect`, `overlapPoint` и `overlapCircle` возвращают boolean и завершаются на первом совпадении без лишних аллокаций. Все пространственные запросы (включая `raycast` / `raycastAll`) принимают `{ targets, includeSensors }` и пропускают выключенные тела (`body.setEnabled(false)`), а также неактивные (`setActive(false)`) и уничтоженные объекты. Дефолты по сенсорам различаются намеренно: лучи пропускают сенсоры без `includeSensors: true`, а запросы rect/point/circle включают сенсоры, если явно не передать `includeSensors: false` (удобно для проверки сбора предметов и триггеров). `queryCircle` / `overlapCircle` проверяют точное расстояние от круга до AABB. Учитываются только зарегистрированные тела.

### Коллизии с тайлмапом

```js
update() {
  this.physics.collideTilemap(this.player, this.map);
  // или один раз:
  // this.physics.addTilemapCollider(this.player, this.map, (player, tile) => {});
}
```

`collideTilemap` разрешает объект относительно твёрдых тайлов и возвращает число попаданий. Нужен `map.getSolidTilesInRect` (есть у `Tilemap`). Подробнее — [tilemaps.md](tilemaps.md).

## Рецепты

### Движение сверху

```js
update() {
  let x = 0;
  let y = 0;
  if (this.input.isDown('KeyA')) x -= 1;
  if (this.input.isDown('KeyD')) x += 1;
  if (this.input.isDown('KeyW')) y -= 1;
  if (this.input.isDown('KeyS')) y += 1;
  if (x || y) {
    const len = Math.hypot(x, y);
    x = (x / len) * 260;
    y = (y / len) * 260;
  }
  this.player.setVelocity(x, y);
}
```

### Прыжок в платформере

```js
if (this.input.isJustDown('Space') && this.player.body.blocked.down) {
  this.player.setVelocityY(-520);
}
```

### Важно про движущиеся платформы

Неподвижные тела не переносят стоящих на них автоматически. Двигайте платформу вручную и смещайте игрока на ту же дельту либо используйте другую схему. Встроенного ограничения «стоять на платформе» нет.

### Ограничения

- Только AABB: нет повёрнутых тел, полигонов и суставов.
- Swept-AABB перехватывает быстрые тела, пересекающие другие тела или твёрдые тайлы внутри подшага интеграции; при экстремальных скоростях уменьшайте `physics.fixedStep` или используйте лучи.
- Сенсоры не расталкиваются, но всё равно требуют зарегистрированного коллайдера.
- `isCircle` не меняет форму коллизии, а `body.setAllowSleep()` — заглушка для совместимости (тела не засыпают). `object.enablePhysics()` возвращает `Body`, а не игровой объект — вызывайте его до цепочки методов спрайта.
- Физический мир один для всех активных сцен, поэтому `setBounds()`, гравитация и коллайдеры глобальны. Чтобы заморозить тела сцены, приостановите её или усыпите, а для разных границ используйте `setCollideWorldBounds(false)` с ручными пределами тел.
