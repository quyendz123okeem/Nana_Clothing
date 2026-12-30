```mermaid
erDiagram
SignupChallenge {
 String id PK
 String email UK
 String phone UK
 String name
 String password
 String providerSid
 String codeHash
 Int attempts
 DateTime createdAt
 DateTime expiresAt
}
User {
 String phone UK
 DateTime phoneVerifiedAt
 string id PK
 String email UK
 String password
 String name
 Boolean verified
}
Role {
 string id PK
 String name UK
}
Permission {
 string id PK
 String name UK
}
UserRole {
 string id PK
 String userId FK
 String roleId FK
}
RolePermission {
 string id PK
 String roleId FK
 String permissionId FK
}
Address {
 string id PK
 String userId FK
 String name
 String phone
 String line
}
Brand {
 string id PK
 String name UK
}
Category {
 string id PK
 String name UK
}
Color {
 string id PK
 String name UK
}
Size {
 string id PK
 String name UK
 String guide
}
Collection {
 string id PK
 String name UK
}
CollectionProduct {
 string id PK
 String collectionId FK
 String productId FK
}
Product {
 string id PK
 String name
 String description
 String material
 Int price
 Int sale
 String categoryId FK
 String brandId FK
 Boolean deleted
}
ProductImage {
 string id PK
 String productId FK
 String url
}
ProductVariant {
 string id PK
 String productId FK
 String colorId FK
 String sizeId FK
 String sku UK
 Int stock
}
InventoryTransaction {
 string id PK
 String variantId FK
 Int delta
 String reason
}
Cart {
 string id PK
 String userId FK
}
CartItem {
 string id PK
 String cartId FK
 String variantId FK
 Int quantity
}
Wishlist {
 string id PK
 String userId FK
 String productId FK
}
Order {
 String requestKey UK
 String requestDigest
 string id PK
 String userId FK
 String email
 String name
 String phone
 String line
 Int total
 Int shipping
 Int discount
 String status
}
OrderItem {
 string id PK
 String orderId FK
 String variantId FK
 Int price
 Int quantity
 String title
}
Payment {
 String checkoutUrl
 DateTime expiresAt
 string id PK
 String orderId FK
 String method
 Int amount
 String status
}
PaymentTransaction {
 string id PK
 String paymentId FK
 String reference UK
 String status
 Int amount
}
Shipment {
 String carrier
 string id PK
 String orderId FK
 String tracking
 String status
}
Coupon {
 string id PK
 String code UK
 Int percent
 DateTime expires
 Boolean active
}
CouponUsage {
 string id PK
 String couponId FK
 String orderId FK
}
Review {
 string id PK
 String userId FK
 String productId FK
 Int rating
 String body
}
Banner {
 string id PK
 String title
 String url
 String href
}
Return {
 DateTime receivedAt
 Boolean restocked
 string id PK
 String orderId FK
 String reason
 String status
}
ChatSession {
 string id PK
 String userId FK
 String token UK
}
ChatMessage {
 string id PK
 String sessionId FK
 String role
 String body
}
UserBehavior {
 string id PK
 String userId FK
 String productId FK
 String kind
 String query
}
ProductEmbedding {
 string id PK
 String productId FK
 FloatList vector
 String source
}
Notification {
 string id PK
 String userId FK
 String body
 Boolean read
}
AuditLog {
 string id PK
 String userId FK
 String action
 String target
}
RefreshToken {
 string id PK
 String userId FK
 String hash UK
 DateTime expires
}
Setting {
 string id PK
 String name UK
 String value
}
AccountToken {
 string id PK
 String userId FK
 String hash UK
 String purpose
 DateTime expires
}
User ||--o{ UserRole : user
Role ||--o{ UserRole : role
Role ||--o{ RolePermission : role
Permission ||--o{ RolePermission : permission
User ||--o{ Address : user
Collection ||--o{ CollectionProduct : collection
Product ||--o{ CollectionProduct : product
Category ||--o{ Product : category
Brand ||--o{ Product : brand
Product ||--o{ ProductImage : product
Product ||--o{ ProductVariant : product
Color ||--o{ ProductVariant : color
Size ||--o{ ProductVariant : size
ProductVariant ||--o{ InventoryTransaction : variant
User ||--o| Cart : user
Cart ||--o{ CartItem : cart
ProductVariant ||--o{ CartItem : variant
User ||--o{ Wishlist : user
Product ||--o{ Wishlist : product
User |o--o{ Order : user
Order ||--o{ OrderItem : order
ProductVariant ||--o{ OrderItem : variant
Order ||--o| Payment : order
Payment ||--o{ PaymentTransaction : payment
Order ||--o| Shipment : order
Coupon ||--o{ CouponUsage : coupon
Order ||--o| CouponUsage : order
User ||--o{ Review : user
Product ||--o{ Review : product
Order ||--o| Return : order
User |o--o{ ChatSession : user
ChatSession ||--o{ ChatMessage : session
User ||--o{ UserBehavior : user
Product |o--o{ UserBehavior : product
Product ||--o| ProductEmbedding : product
User ||--o{ Notification : user
User ||--o{ AuditLog : user
User ||--o{ RefreshToken : user
User ||--o{ AccountToken : user
```
