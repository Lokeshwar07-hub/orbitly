# Orbitly Entity Relationship Diagram

erDiagram
    direction TB

    User {
        UUID id PK
        string name
        string email UK
        string passwordHash
        datetime createdAt
    }

    Organization {
        UUID id PK
        string name
        datetime createdAt
    }

    Membership {
        UUID id PK
        UUID userId FK
        UUID organizationId FK
        UUID departmentId FK "Nullable"
        string role
        boolean canCreateProjects
        datetime createdAt
    }

    Department {
        UUID id PK
        UUID organizationId FK
        string name
    }

    Project {
        UUID id PK
        UUID organizationId FK
        UUID createdByMembershipId FK
        string name
        text description
        string status
        datetime createdAt
        datetime updatedAt
    }

    ProjectMember {
        UUID id PK
        UUID projectId FK
        UUID membershipId FK
    }

    Task {
        UUID id PK
        UUID projectId FK
        string title
        text description
        string status
        string priority
        datetime dueDate
        datetime createdAt
        datetime updatedAt
    }

    TaskAssignment {
        UUID id PK
        UUID taskId FK
        UUID projectMemberId FK
        datetime createdAt
    }

    Comment {
        UUID id PK
        UUID taskId FK
        UUID membershipId FK
        text content
        datetime createdAt
    }

    Invitation {
        UUID id PK
        UUID organizationId FK
        UUID invitedByMembershipId FK
        string email
        string role
        string status
        datetime expiresAt
        datetime createdAt
    }

    Activity {
        UUID id PK
        UUID organizationId FK
        UUID actorMembershipId FK "Nullable"
        UUID projectId FK "Nullable"
        UUID taskId FK "Nullable"
        string action
        datetime createdAt
    }

User ||--o{ Membership : has
Organization ||--o{ Membership : includes
Organization ||--o{ Department : contains
Department o|--o{ Membership : groups

Organization ||--o{ Project : owns
Membership ||--o{ Project : creates
Project ||--o{ ProjectMember : grants_access
Membership ||--o{ ProjectMember : receives_access

Project ||--o{ Task : contains
Task ||--o{ TaskAssignment : has
ProjectMember ||--o{ TaskAssignment : receives

Task ||--o{ Comment : has
Membership ||--o{ Comment : writes

Organization ||--o{ Invitation : issues
Membership ||--o{ Invitation : sends

Organization ||--o{ Activity : records
Membership o|--o{ Activity : performs
Project o|--o{ Activity : references
Task o|--o{ Activity : references
